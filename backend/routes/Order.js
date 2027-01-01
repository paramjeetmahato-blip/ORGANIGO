const express = require("express");
const router = express.Router();

// V146_ROUTE_RATE_LIMITS
// V146_RECOVERY_RATE_INTEGRATION
const {
  orderSubmitLimiter,
  checkoutCapabilitiesLimiter,
  checkoutStatusLimiter,
  checkoutCloseLimiter
}=require("../middleware/apiRateLimits");
const { serializeRiderOrder } = require("../utils/riderOrderPrivacy");
const { createNotification } = require("../utils/notificationService");

async function sendOrderUpdate(order, recipientId, title, event, category = "ORDER") {
  if (!recipientId || !order?.orderId) return;
  try {
    await createNotification({
      recipientId, category, title, message: "Order " + order.orderId + " - " + title,
      referenceId: order.orderId, eventKey: [order.orderId,event,order.__v].join(":"),
      branchId: order.store?.branchId, organizationId: order.store?.organizationId
    });
  } catch {
    console.warn("Order notification could not be saved.");
  }
}
const payments = require("../config/payments");
const { validateTransition } = require("../utils/orderWorkflow");

const {
  validateRiderAction
} = require("../utils/riderWorkflow");
const mongoose = require("mongoose");

const Product = require("../models/Product");
const Order = require("../models/Order");
const CheckoutRequest = require("../models/CheckoutRequest");
const User = require("../models/User");
const commerce = require("../config/commerce");
const {businessId} = require("../utils/businessId");

const { protect, authorize } = require("../middleware/auth");

// Company Control Centre: server-filtered order cohorts; no customer details returned.
router.get("/company-overview",protect,authorize("superadmin"),async(req,res)=>{
  res.set("Cache-Control","no-store");
  const {overviewRange,overviewPipeline,emptyOverview}=require("../utils/companyOverview");
  let range;
  try { range=overviewRange(req.query); }
  catch(error){return res.status(400).json({success:false,message:error.message});}
  try {
    const Branch=require("../models/Branch");
    const branches=await Branch.find({}).select("branchName branchCode address.city").sort({branchName:1,_id:1}).lean();
    const scoped=branches.filter(b=>(!range.city||b.address?.city===range.city)&&(!range.branch||String(b._id)===range.branch));
    if(range.branch&&!scoped.length)return res.status(404).json({success:false,message:"Store not found in this scope."});
    const rows=await Order.aggregate(overviewPipeline(range,range.city||range.branch?scoped.map(b=>b._id):null)).option({maxTimeMS:10000});
    return res.json({success:true,from:range.from,to:range.to,metrics:{...emptyOverview(),...rows[0]?.summary?.[0]},
      performance:rows[0]?.stores||[],
      stores:branches.map(b=>({id:String(b._id),name:b.branchName||b.branchCode,city:b.address?.city||""}))});
  } catch {
    return res.status(503).json({success:false,message:"Company overview unavailable. Please retry."});
  }
});

const RiderProfile = require("../models/RiderProfile");

const {
  getAuthorizedStores,
  assertStoreAccess,
  sameStore,
} = require("../middleware/storeAccess");

// =================================
// PLACE NEW ORDER - CUSTOMER ONLY
// V146_ORDER_REQUEST_ENGINE
// SECURE ADDRESS, PRICE, STOCK & DELIVERY
// =================================



// V146_SERVER_CHECKOUT_GUARD

let checkoutReadyUntil=0;
let checkoutReadinessPromise=null;

async function verifyCheckoutReadiness(){
  if(mongoose.connection.readyState!==1){
    checkoutReadyUntil=0;
    return false;
  }

  if(Date.now()<checkoutReadyUntil){
    return true;
  }

  if(checkoutReadinessPromise){
    return checkoutReadinessPromise;
  }

  checkoutReadinessPromise=(async()=>{
    try{
      const [orderIndexes,registryIndexes]=await Promise.all([
        Order.collection.indexes(),
        CheckoutRequest.collection.indexes()
      ]);

      const orderIndex=orderIndexes.find(
        i=>i.name==="unique_customer_checkout_delivery"
      );

      const registryIndex=registryIndexes.find(
        i=>i.name==="unique_customer_checkout_request"
      );

      const ready=
        orderIndex?.unique===true &&
        JSON.stringify(orderIndex.key)===JSON.stringify({
          userId:1,
          checkoutRequestId:1,
          deliveryIndex:1
        }) &&
        JSON.stringify(orderIndex.partialFilterExpression)
          ===JSON.stringify({
            checkoutRequestId:{$type:"string"}
          }) &&
        registryIndex?.unique===true &&
        !registryIndex.sparse &&
        !registryIndex.partialFilterExpression &&
        JSON.stringify(registryIndex.key)===JSON.stringify({
          userId:1,
          requestId:1
        });

      checkoutReadyUntil=ready?Date.now()+60000:0;

      return ready;

    }catch{
      checkoutReadyUntil=0;
      return false;
    }
  })();

  try{
    return await checkoutReadinessPromise;
  }finally{
    checkoutReadinessPromise=null;
  }
}

mongoose.connection.on("disconnected",()=>{
  checkoutReadyUntil=0;
});

// V146_CHECKOUT_CAPABILITIES
router.get(
  "/checkout-capabilities",
  protect,
  authorize("customer"),
  checkoutCapabilitiesLimiter,
  async(req,res)=>{
    res.set("Cache-Control","no-store");

    try{
      // V146_REGISTRY_READINESS

      const [indexes,registryIndexes]=await Promise.all([
        Order.collection.indexes(),
        CheckoutRequest.collection.indexes()
      ]);

      const registryIndex=registryIndexes.find(
        i=>i.name==="unique_customer_checkout_request"
      );

      const registryReady=
        registryIndex?.unique===true &&
        !registryIndex.sparse &&
        !registryIndex.partialFilterExpression &&
        JSON.stringify(registryIndex.key)===JSON.stringify({
          userId:1,
          requestId:1
        });

      const index=indexes.find(
        i=>i.name==="unique_customer_checkout_delivery"
      );

      const ready=registryReady &&
        index?.unique===true &&
        JSON.stringify(index.key)===JSON.stringify({
          userId:1,
          checkoutRequestId:1,
          deliveryIndex:1
        }) &&
        index.partialFilterExpression
          ?.checkoutRequestId?.$type==="string";

      return res.json({
        success:true,
        protocolVersion:1,
        idempotency:ready,
        recovery:true,
        registry:registryReady,
        safeRetry:ready
      });

    }catch{
      return res.status(503).json({
        success:false,
        idempotency:false,
        safeRetry:false
      });
    }
  }
);


// V146_SAFE_CHECKOUT_CANCELLATION

router.post(
  "/checkout-close/:requestId",
  protect,
  authorize("customer"),
  checkoutCloseLimiter,
  async(req,res)=>{
    res.set("Cache-Control","no-store");

    const requestId=req.params.requestId.toLowerCase();

    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(requestId)){
      return res.status(400).json({
        success:false,
        message:"Invalid checkout request ID."
      });
    }

    let session;
    let result;

    try{
      const indexes=await CheckoutRequest.collection.indexes();

      const unique=indexes.find(
        i=>i.name==="unique_customer_checkout_request"
      );

      if(
        unique?.unique!==true ||
        unique.sparse ||
        unique.partialFilterExpression ||
        JSON.stringify(unique.key)!==JSON.stringify({
          userId:1,
          requestId:1
        })
      ){
        throw new Error("Checkout registry unavailable.");
      }

      session=await mongoose.startSession();

      await session.withTransaction(async()=>{
        result=null;

        const identity={
          userId:req.user.userId,
          requestId
        };

        const registry=await CheckoutRequest.findOneAndUpdate(
          identity,
          {
            $setOnInsert:{
              ...identity,
              status:"PENDING"
            }
          },
          {
            upsert:true,
            new:true,
            session,
            runValidators:true
          }
        );

        const orders=await Order.find({
          userId:req.user.userId,
          checkoutRequestId:requestId
        })
          .select("orderId checkoutGroup deliveryIndex deliveryCount status paymentStatus paymentMethod total")
          .sort({deliveryIndex:1})
          .session(session)
          .lean();

        if(orders.length){
          if(
            orders.length!==orders[0].deliveryCount ||
            orders.some((order,index)=>
              order.deliveryIndex!==index+1 ||
              order.deliveryCount!==orders.length ||
              order.checkoutGroup!==orders[0].checkoutGroup
            )
          ){
            throw new Error("Order confirmation unavailable.");
          }

          result={
            success:true,
            closed:false,
            found:true,
            status:"COMPLETED",
            order:orders[0],
            orders
          };

          return;
        }

        if(registry.status==="COMPLETED"){
          throw new Error("Completed order unavailable.");
        }

        if(
          registry.status==="CANCELLED" ||
          registry.status==="REJECTED"
        ){
          result={
            success:true,
            closed:true,
            found:false,
            status:registry.status
          };

          return;
        }

        const updated=await CheckoutRequest.updateOne(
          {
            ...identity,
            status:"PENDING"
          },
          {
            $set:{
              status:"CANCELLED",
              closedAt:new Date(),
              resolutionCode:"CUSTOMER_CLOSED"
            }
          },
          {
            session,
            runValidators:true
          }
        );

        if(updated.matchedCount!==1){
          throw new Error("Checkout state changed.");
        }

        result={
          success:true,
          closed:true,
          found:false,
          status:"CANCELLED"
        };

      },{
        readConcern:{level:"snapshot"},
        writeConcern:{w:"majority"}
      });

      return res.json(result);

    }catch(error){
      console.warn("Checkout close deferred:",error.name);

      return res.status(503).json({
        success:false,
        code:"CHECKOUT_UNRESOLVED",
        message:"Unable to close checkout safely. Please check again."
      });

    }finally{
      if(session) await session.endSession();
    }
  }
);

// V146_CHECKOUT_RECOVERY_API
router.get(
  "/checkout-status/:requestId",
  protect,
  authorize("customer"),
  checkoutStatusLimiter,
  async (req,res)=>{
    res.set("Cache-Control","no-store");

    const requestId=req.params.requestId.toLowerCase();

    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(requestId)){
      return res.status(400).json({
        success:false,
        message:"Invalid checkout request ID."
      });
    }

    try{
      const orders=await Order.find({
        userId:req.user.userId,
        checkoutRequestId:requestId
      })
        .select("orderId checkoutGroup deliveryIndex deliveryCount status paymentStatus paymentMethod total")
        .sort({deliveryIndex:1})
        .lean();

      if(!orders.length){
        return res.json({
          success:true,
          found:false,
          message:"Order confirmation is not available yet."
        });
      }

      if(orders.length!==orders[0].deliveryCount){
        return res.status(503).json({
          success:false,
          message:"Order confirmation temporarily unavailable."
        });
      }

      return res.json({
        success:true,
        found:true,
        order:orders[0],
        orders
      });

    }catch{
      return res.status(503).json({
        success:false,
        message:"Unable to check order status. Please retry."
      });
    }
  }
);

router.post("/", protect, authorize("customer"), orderSubmitLimiter, async (req, res) => {
  let session;
  let requestId;
  let requestHash;

  async function findPrevious(activeSession){
    if(!requestId) return null;

    const query=Order.find({
      userId:req.user.userId,
      checkoutRequestId:requestId
    })
      .select("+checkoutRequestHash")
      .sort({deliveryIndex:1});

    if(activeSession) query.session(activeSession);

    const orders=await query;

    if(!orders.length) return null;

    if(orders.some(order=>
      order.checkoutRequestHash!==requestHash
    )){
      return {conflict:true};
    }

    if(orders.length!==orders[0].deliveryCount){
      throw new Error("Checkout recovery unavailable.");
    }

    return {orders};
  }

  function sendConfirmation(orders,status){
    const safeOrders=orders.map(order=>{
      const data=order.toObject();

      delete data.checkoutRequestHash;
      delete data.checkoutRequestId;
      delete data.checkoutKey;
      delete data.refundKey;

      return data;
    });

    const first=safeOrders[0];

    return res.status(status).json({
      success:true,
      message:"Order placed successfully!",
      ...(safeOrders.length>1 && {
        checkoutGroup:first.checkoutGroup,
        orders:safeOrders,
        total:safeOrders.reduce(
          (sum,order)=>sum+Math.round(order.total*100),0
        )/100
      }),
      order:first.paymentMethod===payments.online
        ? {
            orderId:first.orderId,
            status:first.status,
            total:first.total
          }
        : first
    });
  }

  try {
    requestId=req.body.checkoutRequestId;

    if(requestId!==undefined){
      if(
        typeof requestId!=="string" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)
      ){
        return res.status(400).json({
          success:false,
          message:"Invalid checkout request ID."
        });
      }

      requestId=requestId.toLowerCase();

      res.set("Cache-Control","no-store");

      if(!await verifyCheckoutReadiness()){
        return res.status(503).json({
          success:false,
          code:"CHECKOUT_UNAVAILABLE",
          message:"Secure checkout is temporarily unavailable."
        });
      }

      const payload={...req.body};
      delete payload.checkoutRequestId;

      function canonical(value){
        if(Array.isArray(value)){
          return value.map(canonical);
        }

        if(value && typeof value==="object"){
          return Object.fromEntries(
            Object.keys(value).sort().map(
              key=>[key,canonical(value[key])]
            )
          );
        }

        return value;
      }

      requestHash=require("node:crypto")
        .createHash("sha256")
        .update(JSON.stringify(canonical(payload)))
        .digest("hex");

      const previous=await findPrevious();

      if(previous?.conflict){
        return res.status(409).json({
          success:false,
          message:"Checkout request payload changed."
        });
      }

      if(previous?.orders){
        return sendConfirmation(previous.orders,200);
      }
    }

    session = await mongoose.startSession();

    const {
      customer,
      location,
      items,
      selectedAddressId,
      deliveryAddressType,
    } = req.body;

    const online = req.body.paymentMethod === payments.online;
    if (online && !payments.enabled(Order.db.name)) {
      return res.status(400).json({success:false,message:"Online test payments are disabled."});
    }
    if (req.body.paymentMethod && !online && req.body.paymentMethod !== "Cash on Delivery") {
      return res.status(400).json({success:false,message:"Unsupported payment method."});
    }

    // REQUIRED DETAILS
    if (!customer?.phone || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please provide all required order details.",
      });
    }

    // VERIFY REGISTERED PHONE
    if (String(customer.phone) !== String(req.user.phone)) {
      return res.status(400).json({
        success: false,
        message: "Please use your registered mobile number.",
      });
    }

    // VERIFY DELIVERY MODE
    if (!["saved", "gps"].includes(deliveryAddressType)) {
      return res.status(400).json({
        success: false,
        message: "Please select a valid delivery address type.",
      });
    }

    // VALIDATE PRODUCT QUANTITIES
    commerce.check(items.length<=100,"Too many cart lines.");
    const {normalizeSellerCart} =
      require("../utils/normalizeSellerCart");

    const {cartIdentity} =
      require("../utils/cartIdentity");

    let normalizedItems;

    try {
      normalizedItems = normalizeSellerCart(items);
    } catch (error) {
      return res.status(400).json({
        success:false,
        message:error.customerMessage || "Invalid cart."
      });
    }

    const quantities = new Map(
      normalizedItems.map(item=>[
        cartIdentity(item.productId,item.storeId),
        item.quantity
      ])
    );

    let savedOrder, savedOrders;
    let replayed=false;

    // V146_ATOMIC_CHECKOUT_REGISTRY

    await session.withTransaction(async () => {
      replayed=false;

      let registry;

      if(requestId){
        registry=await CheckoutRequest.findOneAndUpdate(
          {
            userId:req.user.userId,
            requestId
          },
          {
            $setOnInsert:{
              userId:req.user.userId,
              requestId,
              requestHash,
              status:"PENDING"
            }
          },
          {
            upsert:true,
            new:true,
            session,
            runValidators:true
          }
        ).select("+requestHash");

        if(
          registry.status==="CANCELLED" ||
          registry.status==="REJECTED"
        ){
          const error=new Error("Checkout request is closed.");
          error.checkoutClosed=true;
          throw error;
        }

        if(registry.requestHash!==requestHash){
          const error=new Error("Checkout request payload changed.");
          error.checkoutConflict=true;
          throw error;
        }
      }

      const previous=await findPrevious(session);

      if(previous?.conflict){
        const error=new Error(
          "Checkout request payload changed."
        );
        error.checkoutConflict=true;
        throw error;
      }

      if(previous?.orders){
        savedOrders=previous.orders;
        savedOrder=savedOrders[0];

        if(requestId){
          await CheckoutRequest.updateOne(
            {
              userId:req.user.userId,
              requestId,
              requestHash,
              status:{$in:["PENDING","COMPLETED"]}
            },
            {
              $set:{
                status:"COMPLETED",
                checkoutGroup:savedOrder.checkoutGroup,
                completedAt:new Date()
              }
            },
            {session,runValidators:true}
          );
        }

        replayed=true;
        return;
      }

      if(registry?.status==="COMPLETED"){
        throw new Error(
          "Completed checkout records are unavailable."
        );
      }

      // =================================
      // GET CUSTOMER FROM DATABASE
      // =================================

      const user = await User.findById(req.user.userId).session(session);

      if (!user || !user.isActive || user.role !== "customer") {
        throw new Error("Your account is inactive or unavailable.");
      }

      if (!user.name || user.name.trim().length < 3) {
        throw new Error(
          "Please update your registered name before placing an order."
        );
      }

      let orderAddress = "";
      let orderCity = "";
      let orderState = "";
      let orderPincode = "";
      let orderLocation = {};
      let verifiedAddressId = null;

      // =================================
      // MODE 1: SAVED ADDRESS
      // =================================

      if (deliveryAddressType === "saved") {

        if (
          !selectedAddressId ||
          !/^[0-9a-fA-F]{24}$/.test(String(selectedAddressId))
        ) {
          throw new Error("Please select a valid saved address.");
        }

        const selectedAddress = user.addresses.id(selectedAddressId);

        if (!selectedAddress) {
          throw new Error(
            "Selected address does not belong to your account."
          );
        }

        orderAddress = [
          selectedAddress.houseNo, selectedAddress.floor,
          selectedAddress.area,
          selectedAddress.landmark,
        ]
          .filter(Boolean)
          .join(", ");

        orderCity = String(selectedAddress.city || "").trim();
        orderState = String(selectedAddress.state || "").trim();
        orderPincode = String(selectedAddress.pincode || "").trim();

        if (orderAddress.length < 5) {
          throw new Error("Your saved address is incomplete.");
        }

        const lat = Number(selectedAddress.latitude);
        const lng = Number(selectedAddress.longitude);

        if (
          selectedAddress.latitude==null || selectedAddress.longitude==null ||
          !Number.isFinite(lat) ||
          !Number.isFinite(lng) ||
          lat < -90 ||
          lat > 90 ||
          lng < -180 ||
          lng > 180
        ) {
          throw new Error(
            "Please update your saved address location before ordering."
          );
        }

        verifiedAddressId = selectedAddress._id;

        orderLocation = {
          name: selectedAddress.label || "Saved Address",
          fullAddress: [
            orderAddress,
            orderCity,
            orderState,
            orderPincode,
          ]
            .filter(Boolean)
            .join(", "),
          latitude: lat,
          longitude: lng,
        };
      }

      // =================================
      // MODE 2: CURRENT GPS LOCATION
      // =================================

      else if (deliveryAddressType === "gps") {

        orderAddress = String(customer.address || "").trim();
        orderCity = String(customer.city || "").trim();
        orderState = String(customer.state || "").trim();
        orderPincode = String(customer.pincode || "").trim();

        if (orderAddress.length < 5 || orderAddress.length > 300) {
          throw new Error("Please provide a valid GPS delivery address.");
        }

        // V1481_STRICT_GPS_VALIDATION
        const rawLat = location?.latitude;
        const rawLng = location?.longitude;

        const validCoordinate = value =>
          (typeof value === "number" ||
            (typeof value === "string" &&
              /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(value.trim()))) &&
          Number.isFinite(Number(value));

        const lat = validCoordinate(rawLat)
          ? Number(rawLat) : NaN;
        const lng = validCoordinate(rawLng)
          ? Number(rawLng) : NaN;

        if (
          !Number.isFinite(lat) ||
          !Number.isFinite(lng) ||
          lat < -90 ||
          lat > 90 ||
          lng < -180 ||
          lng > 180
        ) {
          throw new Error("Please provide a valid GPS location.");
        }

        orderLocation = {
          name: String(location?.name || "Current GPS Location"),
          fullAddress: String(
            location?.fullAddress || orderAddress
          ).slice(0, 500),
          latitude: lat,
          longitude: lng,
        };

        verifiedAddressId = null;
      }

      // =================================
      // FINAL ADDRESS VALIDATION
      // =================================

      if (
        !orderCity ||
        !orderState ||
        !/^\d{6}$/.test(orderPincode)
      ) {
        throw new Error(
          "Please provide a valid city, state and 6-digit pincode."
        );
      }

      // =================================
      // DYNAMIC DELIVERY SETTINGS FROM MONGODB
      // =================================

      const shop=await commerce.store(session);
      const lookup={userId:user._id,scope:shop.scope,__v:req.body.version};
      commerce.check(req.body.scope===shop.scope && Number.isInteger(req.body.version),"Refresh your cart before checkout.");
      const cart=await commerce.Cart.findOne(lookup).session(session);
      commerce.check(cart && cart.items.length && cart.items.length===quantities.size &&
        cart.items.every(i=>quantities.get(cartIdentity(i.productId,i.storeId))===i.quantity),"Your cart changed. Review your items.");
      const plan=await require("../config/marketplace").quote(cart.items,shop,orderLocation,req.body.extras,session,user._id);
      const split=plan.groups.length>1;
      commerce.check(!online || !split,"Select cash on delivery for multiple stores.");
      commerce.check(req.body.planId===plan.planId ||
        (!req.body.planId && !split && plan.store.code===shop.scope),"Delivery plan changed. Review your cart again.");
      commerce.check(plan.charges.total/100===req.body.expectedTotal && (!online || plan.charges.total>=100),
        "Total changed. Review your bill before ordering.");
      const checkoutGroup="ORG-"+new mongoose.Types.ObjectId().toString().toUpperCase();
      savedOrders=[];
      for (const [index,group] of plan.groups.entries()) {
        const {rows:orderItems,charges,store,distance:deliveryDistance}=group;
        const calculatedTotal=charges.total/100;
        const initialStatus = online ? payments.waiting : "Order Placed";
        const newOrder = new Order({

          userId: user._id,

          selectedAddressId: verifiedAddressId,

          orderId: split ? checkoutGroup+"-"+(index+1) : checkoutGroup,
          checkoutGroup, deliveryIndex:index+1, deliveryCount:plan.groups.length,

          ...(requestId && {
            checkoutRequestId:requestId,
            checkoutRequestHash:requestHash
          }),

          customer: {
            name: user.name.trim(),
            phone: user.phone,
            address: orderAddress,
            city: orderCity,
            state: orderState,
            pincode: orderPincode,
          },

          location: orderLocation,

          items: orderItems, store, charges,

          total: Number(calculatedTotal.toFixed(2)),

          deliveryDistance: Number(deliveryDistance.toFixed(2)),

          paymentMethod: online ? payments.online : "Cash on Delivery",
          ...(online && {checkoutKey:require("node:crypto").randomUUID(),paymentExpiresAt:new Date(Date.now()+payments.duration)}),

          paymentStatus: online ? payments.pending : "Pending - Cash on Delivery",

          status: initialStatus,

          statusHistory: [
            {
              status: initialStatus,
              message: online ? "Waiting for test payment." : "Your order has been placed successfully.",
              updatedAt: new Date(),
            },
          ],

          // V1481_TRUSTED_MAP_LINK
          mapLink: "/map#" + orderLocation.latitude + "," + orderLocation.longitude,

          orderDate: new Date(),
        });

        await commerce.moveStock(newOrder,-1,session);
        newOrder.invoiceId=businessId("invoice",newOrder._id);
        const createdOrders = await Order.create(
          [newOrder],
          { session }
        );

        await require("../services/vendorLedger").capture(createdOrders[0],session);
        savedOrders.push(createdOrders[0]);
      }
      cart.items=[];
      await cart.save({session});
      savedOrder = savedOrders[0];

      if(requestId){
        const result=await CheckoutRequest.updateOne(
          {
            userId:req.user.userId,
            requestId,
            requestHash,
            status:"PENDING"
          },
          {
            $set:{
              status:"COMPLETED",
              checkoutGroup:savedOrder.checkoutGroup,
              completedAt:new Date()
            }
          },
          {
            session,
            runValidators:true
          }
        );

        if(result.matchedCount!==1){
          throw new Error("Checkout registry confirmation failed.");
        }
      }
    });

    return sendConfirmation(
      savedOrders,replayed?200:201
    );

  } catch (error) {

    if(error.checkoutClosed){
      res.set("Cache-Control","no-store");

      return res.status(409).json({
        success:false,
        code:"CHECKOUT_CLOSED",
        message:"This checkout request has been closed."
      });
    }

    if(error.checkoutConflict){
      return res.status(409).json({
        success:false,
        message:"Checkout request payload changed."
      });
    }

    if(requestId && requestHash){
      try{
        const previous=await findPrevious();

        if(previous?.conflict){
          return res.status(409).json({
            success:false,
            message:"Checkout request payload changed."
          });
        }

        if(previous?.orders){
          return sendConfirmation(previous.orders,200);
        }
      }catch{
        console.warn("Checkout recovery deferred.");
      }
    }

    // V146_SAFE_ORDER_FAILURE

    console.error("Place Order Error:", error);

    if(requestId){
      res.set("Cache-Control","no-store");

      return res.status(503).json({
        success:false,
        code:"CHECKOUT_UNRESOLVED",
        message:"Order confirmation is pending. Check your order status before retrying."
      });
    }

    return res.status(error.customerMessage?400:503).json({
      success:false,
      message:error.customerMessage ||
        "Unable to confirm your order. Check My Orders before retrying."
    });

  } finally {

    if (session) {
      await session.endSession();
    }
  }
});

// =================================
// CUSTOMER - GET MY ORDERS
// =================================

router.get(
  "/my-orders",
  protect,
  authorize("customer"),
  async (req, res) => {
    try {
      const orders = await Order.find({
        userId: req.user.userId,
      }).sort({ createdAt: -1 });

      res.status(200).json({
        success: true,
        totalOrders: orders.length,
        orders,
      });

    } catch (error) {
      console.error("My Orders Error:", error);

      res.status(500).json({
        success: false,
        message: "Unable to fetch your orders.",
      });
    }
  }
);

// =================================
// CUSTOMER - GET ONE OWN ORDER
// =================================

router.get(
  "/my-orders/:orderId",
  protect,
  authorize("customer"),
  async (req, res) => {
    try {
      const order = await Order.findOne({
        orderId: req.params.orderId,
        userId: req.user.userId,
      });

      if (!order) {
        return res.status(404).json({
          success: false,
          message: "Order not found.",
        });
      }

      res.status(200).json({
        success: true,
        order,
      });

    } catch (error) {
      console.error("Order Details Error:", error);

      res.status(500).json({
        success: false,
        message: "Unable to fetch order details.",
      });
    }
  }
);

// =================================
// CUSTOMER - CANCEL OWN ORDER
// =================================

router.patch(
  "/my-orders/:orderId/cancel",
  protect,
  authorize("customer"),
  async (req, res) => {
    try {
      const { reason } = req.body;

      const order = await Order.findOne({
        orderId: req.params.orderId,
        userId: req.user.userId,
      });

      if (!order) {
        return res.status(404).json({
          success: false,
          message: "Order not found.",
        });
      }

      if (order.paymentMethod === payments.online) return res.status(409).json({message:"Contact the store for a paid test order."});
      const cancellableStatuses = ["Order Placed", "Confirmed"];

      if (!cancellableStatuses.includes(order.status)) {
        return res.status(400).json({
          success: false,
          message: "This order can no longer be cancelled.",
        });
      }

      const previousStatus = order.status;

      validateTransition({
        currentStatus: previousStatus,
        nextStatus: "Cancelled",
        role: req.user.role,
        onlinePayment: order.paymentMethod === payments.online
      });

      order.status = "Cancelled";
      order.cancelledAt = new Date();

      order.cancellationReason =
        typeof reason === "string" ? reason.trim().slice(0, 300) : "";

      order.statusHistory.push({
        status: "Cancelled",
        message: order.cancellationReason
          ? `Order cancelled by customer. Reason: ${order.cancellationReason}`
          : "Order cancelled by customer.",
        updatedAt: new Date(),
      });

      await cancelWithStock(order, [previousStatus]);

      res.status(200).json({
        success: true,
        message: "Your order has been cancelled successfully.",
        order,
      });

    } catch (error) {
      if ([400,403,409].includes(error.status)) {
        return res.status(error.status).json({
          success: false,
          message: error.message
        });
      }

      console.error("Cancel Order Error:", error);

      res.status(500).json({
        success: false,
        message: "Unable to cancel your order.",
      });
    }
  }
);

// =================================
// ADMIN - GET ALL RIDERS
// =================================

router.get(
  "/riders",
  protect,
  authorize("admin", "superadmin"),
  async (req, res) => {
    try {
      const stores = await getAuthorizedStores(
        req.user,
        "MANAGE_DELIVERY",
        { allowSuperAdmin: true }
      );

      if (!stores.length) {
        return res.json({
          success: true,
          totalRiders: 0,
          riders: [],
        });
      }

      const profiles = await RiderProfile.find({
        accountStatus: "ACTIVE",
        $or: stores.map(store => ({
          organizationId: store.organizationId,
          branchId: store._id,
        })),
      }).select("userId branchId organizationId");

      const riders = await User.find({
        _id: { $in: profiles.map(profile => profile.userId) },
        role: "rider",
        isActive: true,
      })
        .select("name phone email")
        .sort({ name: 1 });

      res.status(200).json({
        success: true,
        totalRiders: riders.length,
        riders:riders.map(rider=>{
          const profile=profiles.find(p=>
            String(p.userId)===String(rider._id)
          );
          return {
            ...rider.toJSON(),
            branchId:profile.branchId,
            organizationId:profile.organizationId,
          };
        }),
      });

    } catch (error) {
      console.error("Get Riders Error:", error);

      res.status(500).json({
        success: false,
        message: "Unable to fetch riders.",
      });
    }
  }
);

// =================================
// ADMIN - ASSIGN RIDER TO ORDER
// =================================

router.patch(
  "/:orderId/assign-rider",
  protect,
  authorize("admin"),
  async (req, res) => {
    try {
      const { riderId } = req.body;

      if (!riderId) {
        return res.status(400).json({
          success: false,
          message: "Please select a rider.",
        });
      }

      if (!/^[0-9a-fA-F]{24}$/.test(riderId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid rider ID.",
        });
      }

      const rider = await User.findOne({
        _id: riderId,
        role: "rider",
        isActive: true,
      });

      if (!rider) {
        return res.status(404).json({
          success: false,
          message: "Active rider not found.",
        });
      }

      const order = await Order.findOne({
        orderId: req.params.orderId,
      });

      if (!order) {
        return res.status(404).json({
          success: false,
          message: "Order not found.",
        });
      }

      // RIDER_ASSIGNMENT_SECURITY_V1

      if (order.status !== "Packed") {
        return res.status(400).json({
          success: false,
          message: "Order must be packed before rider assignment.",
        });
      }

      if (
        !order.store?.branchId ||
        !order.store?.organizationId
      ) {
        return res.status(409).json({
          success: false,
          message: "Order store mapping must be verified before assignment.",
        });
      }

      const authorizedStore = await assertStoreAccess(
        req.user,
        order.store.branchId,
        "MANAGE_DELIVERY"
      );

      if (
        String(authorizedStore.organizationId) !==
        String(order.store.organizationId)
      ) {
        return res.status(403).json({
          success: false,
          message: "Invalid order store mapping.",
        });
      }

      const riderProfile = await RiderProfile.findOne({
        userId: rider._id,
        accountStatus: "ACTIVE",
      });

      if (!sameStore(order, riderProfile)) {
        return res.status(403).json({
          success: false,
          message: "Rider must belong to the same store as the order.",
        });
      }

      if (
        order.paymentMethod === payments.online &&
        (
          order.paymentStatus !== "Paid" ||
          !order.paidAt
        )
      ) {
        return res.status(409).json({
          success: false,
          message: "Verified payment is required."
        });
      }

      if (order.riderId) {
        return res.status(409).json({
          success: false,
          message: "A rider is already assigned."
        });
      }

      const assignedAt = new Date();

      const filter = {
        _id: order._id,
        status: "Packed",
        riderId: null,
        __v: order.__v,
        "store.branchId": order.store.branchId,
        "store.organizationId": order.store.organizationId
      };

      if (order.paymentMethod === payments.online) {
        filter.paymentMethod = payments.online;
        filter.paymentStatus = "Paid";
        filter.paidAt = { $ne: null };
      } else {
        filter.paymentMethod = order.paymentMethod;
      }

      const assignedOrder = await Order.findOneAndUpdate(
        filter,
        {
          $set: {
            riderId: rider._id,
            riderName: rider.name,
            riderPhone: rider.phone,
            riderAssignedAt: assignedAt,

            // RIDER_ASSIGNMENT_WORKFLOW_V2

            riderAssignmentStatus: "ASSIGNED",
            riderAcceptedAt: null,
            riderRejectedAt: null,
            riderRejectionReason: "",
            riderPickedUpAt: null,
            riderCompletedAt: null,

            riderLocation: {
              latitude: null,
              longitude: null,
              updatedAt: null
            }
          },
          $inc: { __v: 1 },
          $push: {
            statusHistory: {
              status: "Packed",
              message: `Delivery assigned to ${rider.name}.`,
              updatedAt: assignedAt
            },

            riderAssignmentHistory: {
              riderId: rider._id,
              status: "ASSIGNED",
              actorId: req.user.userId,
              reason: "",
              updatedAt: assignedAt
            }
          }
        },
        {
          returnDocument: "after",
          runValidators: true
        }
      );

      if (!assignedOrder) {
        return res.status(409).json({
          success: false,
          message: "Order changed. Refresh before assigning."
        });
      }

      await sendOrderUpdate(assignedOrder, rider._id, "New pickup request", "assigned", "DELIVERY");
      res.status(200).json({
        success: true,
        message: "Rider assigned successfully!",
        order: assignedOrder,
      });

    } catch (error) {
      if ([400,403,409].includes(error.status)) {
        return res.status(error.status).json({
          success: false,
          message: error.message,
        });
      }

      console.error("Assign Rider Error:", error);

      res.status(500).json({
        success: false,
        message: "Unable to assign rider.",
      });
    }
  }
);

// =================================
// RIDER - GET MY ASSIGNED ORDERS
// =================================

router.get(
  "/rider/my-orders",
  protect,
  authorize("rider"),
  async (req, res) => {
    try {
      // RIDER_ORDER_PRIVACY_V1

      res.set("Cache-Control", "no-store");



      const profile = await RiderProfile.findOne({
        userId: req.user.userId,
        accountStatus: "ACTIVE"
      });

      if (
        !profile ||
        !profile.branchId ||
        !profile.organizationId
      ) {
        return res.status(403).json({
          success: false,
          message: "Active rider profile required."
        });
      }

      const records = await Order.find({
        riderId: req.user.userId,
        "store.branchId": profile.branchId,
        "store.organizationId": profile.organizationId,
        status: {
          $in: [
            "Packed",
            "Out for Delivery",
            "Delivered"
          ]
        },
        riderAssignmentStatus: {
          $nin: [
            "REJECTED",
            "REVOKED",
            "FAILED",
            "UNASSIGNED"
          ]
        }
      })
      .sort({ createdAt: -1 })
      .lean();

      const orders = records
        .filter(order => sameStore(order, profile))
        .map(serializeRiderOrder)
        .filter(Boolean);

      return res.status(200).json({
        success: true,
        totalOrders: orders.length,
        orders
      });

    } catch (error) {
      console.error("Rider Orders Error:", error.name);

      return res.status(500).json({
        success: false,
        message: "Unable to fetch assigned orders."
      });
    }
  }
);

// =================================
// RIDER_ACCEPT_REJECT_V1
// =================================

router.patch(
  "/rider/:orderId/assignment",
  protect,
  authorize("rider"),
  async (req, res) => {
    try {
      res.set("Cache-Control", "no-store");

      const { action, reason = "" } = req.body || {};

      if (!["ACCEPT", "REJECT"].includes(action)) {
        return res.status(400).json({
          success: false,
          message: "Invalid assignment action."
        });
      }

      const actorId = req.user.userId;

      const order = await Order.findOne({
        orderId: req.params.orderId,
        riderId: actorId
      });

      if (!order) {
        return res.status(404).json({
          success: false,
          message: "Assigned order not found."
        });
      }

      const profile = await RiderProfile.findOne({
        userId: actorId,
        accountStatus: "ACTIVE"
      });

      if (!profile || !sameStore(order, profile)) {
        return res.status(403).json({
          success: false,
          message: "Active store assignment required."
        });
      }

      if (
        action === "ACCEPT" &&
        profile.dutyStatus !== "ONLINE"
      ) {
        return res.status(409).json({
          success: false,
          message: "Go online before accepting a delivery."
        });
      }

      if (
        order.paymentMethod === payments.online &&
        (
          order.paymentStatus !== "Paid" ||
          !order.paidAt
        )
      ) {
        return res.status(409).json({
          success: false,
          message: "Verified payment is required."
        });
      }

      const nextStatus =
        action === "ACCEPT" ? "ACCEPTED" : "REJECTED";

      const validated = validateRiderAction({
        order,
        actorId,
        role: req.user.role,
        nextStatus,
        reason
      });

      const now = new Date();

      const filter = {
        _id: order._id,
        riderId: actorId,
        status: "Packed",
        __v: order.__v,
        "store.branchId": order.store.branchId,
        "store.organizationId": order.store.organizationId,
        paymentMethod: order.paymentMethod
      };

      if (order.riderAssignmentStatus == null) {
        filter.riderAssignmentStatus = null;
      } else {
        filter.riderAssignmentStatus =
          order.riderAssignmentStatus;
      }

      if (order.paymentMethod === payments.online) {
        filter.paymentStatus = "Paid";
        filter.paidAt = { $ne: null };
      }

      const changes = {
        riderAssignmentStatus: nextStatus
      };

      if (nextStatus === "ACCEPTED") {
        changes.riderAcceptedAt = now;
      } else {
        Object.assign(changes, { riderId: null, riderName: "", riderPhone: "", riderAssignedAt: null, riderLocation: null });
        changes.riderRejectedAt = now;
        changes.riderRejectionReason = validated.reason;
      }

      const result = await Order.findOneAndUpdate(
        filter,
        {
          $set: changes,
          $inc: { __v: 1 },
          $push: {
            riderAssignmentHistory: {
              riderId: actorId,
              actorId,
              status: nextStatus,
              reason: nextStatus === "REJECTED"
                ? validated.reason
                : "",
              updatedAt: now
            },
            statusHistory: {
              status: "Packed",
              message: nextStatus === "ACCEPTED"
                ? "Delivery request accepted."
                : "Delivery request declined.",
              updatedAt: now
            }
          }
        },
        {
          returnDocument: "after",
          runValidators: true
        }
      );

      if (!result) {
        return res.status(409).json({
          success: false,
          message: "Assignment changed. Please refresh."
        });
      }

      return res.status(200).json({
        success: true,
        message: nextStatus === "ACCEPTED"
          ? "Delivery accepted successfully."
          : "Delivery rejected successfully.",
        orderId: result.orderId,
        riderAssignmentStatus: result.riderAssignmentStatus
      });

    } catch (error) {
      if ([400, 403, 409].includes(error.status)) {
        return res.status(error.status).json({
          success: false,
          message: error.message
        });
      }

      console.error("Rider Assignment Error:", error.name);

      return res.status(500).json({
        success: false,
        message: "Unable to update delivery assignment."
      });
    }
  }
);

// =================================
// RIDER - UPDATE DELIVERY STATUS
// =================================

router.patch(
  "/rider/:orderId/status",
  protect,
  authorize("rider"),
  async (req, res) => {
    try {
      const { status } = req.body;

      const allowedStatuses = [
        "Out for Delivery",
        "Delivered",
      ];

      if (!allowedStatuses.includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid rider delivery status.",
        });
      }

      const order = await Order.findOne({
        orderId: req.params.orderId,
        riderId: req.user.userId,
      });

      if (!order) {
        return res.status(404).json({
          success: false,
          message: "Assigned order not found.",
        });
      }

      if (["Cancelled", "Delivered", payments.waiting].includes(order.status)) {
        return res.status(400).json({
          success: false,
          message: "This order is already completed or cancelled.",
        });
      }

      if (status === "Out for Delivery" && order.status !== "Packed") {
        return res.status(400).json({
          success: false,
          message: "Order must be packed before delivery.",
        });
      }

      if (status === "Delivered" && order.status !== "Out for Delivery") {
        return res.status(400).json({
          success: false,
          message: "Order must be out for delivery first.",
        });
      }

      // RIDER_PICKUP_SECURITY_V1

      res.set("Cache-Control", "no-store");

      const profile = await RiderProfile.findOne({
        userId: req.user.userId,
        accountStatus: "ACTIVE"
      });

      if (!profile || !sameStore(order, profile)) {
        return res.status(403).json({
          success: false,
          message: "Active store assignment required."
        });
      }

      if (
        status === "Out for Delivery" &&
        profile.dutyStatus !== "ONLINE"
      ) {
        return res.status(409).json({
          success: false,
          message: "Go online before confirming pickup."
        });
      }

      const assignmentStatus =
        status === "Out for Delivery"
          ? "PICKED_UP"
          : "COMPLETED";

      validateRiderAction({
        order,
        actorId: req.user.userId,
        role: req.user.role,
        nextStatus: assignmentStatus
      });

      const actionTime = new Date();

      // Save a COD receipt in the same conditional write as rider completion.
      const receipt = {};
      const paymentGuard = {};
      if (status === "Delivered" && ["COD", "Cash on Delivery"].includes(order.paymentMethod)) {
        if (order.paymentStatus === "Paid" && order.paidAt) {
          Object.assign(paymentGuard, {paymentStatus:"Paid", paidAt:order.paidAt});
        } else {
          const amount = Math.round(order.total * 100);
          if (!["Pending", "Pending - Cash on Delivery"].includes(order.paymentStatus) ||
              order.paidAt != null || order.paymentReference != null ||
              !Number.isFinite(order.total) || !Number.isSafeInteger(amount) || amount < 0) {
            return res.status(409).json({success:false, message:"Check payment with the store before completing delivery."});
          }
          if (req.body.cashReceived !== true || req.body.amountPaise !== amount) {
            return res.status(409).json({success:false, message:"Refresh the order and confirm the exact cash amount received."});
          }
          Object.assign(paymentGuard, {paymentStatus:order.paymentStatus, paidAt:null,
            paymentReference:null, total:order.total});
          Object.assign(receipt, {paymentStatus:"Paid", paidAt:actionTime,
            paymentReference:"COD-" + require("node:crypto").randomUUID(), collectedBy:req.user.userId});
        }
      }

      const assignmentChanges = {
        riderAssignmentStatus: assignmentStatus
      };

      if (assignmentStatus === "PICKED_UP") {
        assignmentChanges.riderPickedUpAt = actionTime;
      } else {
        assignmentChanges.riderCompletedAt = actionTime;
      }

      const previousStatus = order.status;

      validateTransition({
        currentStatus: previousStatus,
        nextStatus: status,
        role: req.user.role,
        riderAssigned:
          String(order.riderId) === String(req.user.userId),
        onlinePayment: order.paymentMethod === payments.online,
        paymentVerified:
          order.paymentStatus === "Paid" &&
          Boolean(order.paidAt)
      });

      order.status = status;

      order.statusHistory.push({
        status,
        message:
          status === "Delivered"
            ? "Your order has been delivered successfully."
            : "Your order is out for delivery.",
        updatedAt: new Date(),
      });

      const saveStatus = session => Order.updateOne(
        {
          _id: order._id,
          riderId: req.user.userId,
          status: previousStatus,
          __v: order.__v,
          riderAssignmentStatus:
            order.riderAssignmentStatus ?? null,
          "store.branchId": order.store.branchId,
          "store.organizationId": order.store.organizationId,
          ...paymentGuard,
          paymentMethod: order.paymentMethod,
          ...(order.paymentMethod === payments.online
            ? {
                paymentStatus: "Paid",
                paidAt: { $ne: null }
              }
            : {})
        },
        {
          $set: {
            status,
            ...assignmentChanges,
            ...receipt
          },
          $inc: { __v: 1 },
          $push: {
            statusHistory: order.statusHistory.at(-1),
            riderAssignmentHistory: {
              riderId: req.user.userId,
              actorId: req.user.userId,
              status: assignmentStatus,
              reason: "",
              updatedAt: actionTime
            }
          }
        },
        { runValidators: true, session }
      );

      const result = status === "Delivered"
        ? await mongoose.connection.transaction(async session => {
            const updated = await saveStatus(session);
            if (updated.modifiedCount === 1) {
              try{
                await require("../modules/accounting/services/postingEngine").postDeliveryCost({orderId:order._id,actorId:req.user.userId,session,auditRequest:req});
              }catch(error){
                if(error.clientStatus===409)throw Object.assign(Error("Delivery accounting needs review. Contact store support."),{status:409});
                throw error;
              }
              await require("../services/riderFinance").creditDelivery(order, req.user.userId, actionTime, session);
            }
            return updated;
          })
        : await saveStatus(null);

      if (result.modifiedCount !== 1) {
        return res.status(409).json({
          success: false,
          message: "Order changed. Please refresh."
        });
      }

      const freshOrder = await Order.findOne({
        _id: order._id,
        riderId: req.user.userId
      });

      res.set("Cache-Control", "no-store");
      if (!freshOrder || !sameStore(freshOrder, profile)) {
        return res.status(409).json({success:false, message:"Refresh assignments."});
      }
      await sendOrderUpdate(freshOrder, freshOrder.userId, status, status);
      res.status(200).json({
        success: true,
        message: "Delivery status updated successfully!",
        order: serializeRiderOrder(freshOrder),
      });

    } catch (error) {
      if ([400,403,409].includes(error.status)) {
        return res.status(error.status).json({
          success: false,
          message: error.message
        });
      }

      console.error("Rider Status Error:", error.name);

      res.status(500).json({
        success: false,
        message: "Unable to update delivery status.",
      });
    }
  }
);

// =================================
// RIDER - UPDATE LIVE GPS LOCATION
// =================================

router.patch(
  "/rider/:orderId/location",
  protect,
  authorize("rider"),
  async (req, res) => {
    try {
      // RIDER_GPS_SECURITY_V1

      res.set("Cache-Control", "no-store");

      const {
        latitude, longitude, accuracy, capturedAt
      } = req.body || {};

      // V1481_RIDER_GPS_PROTECTION
      if (
        accuracy !== undefined &&
        (typeof accuracy !== "number" ||
          !Number.isFinite(accuracy) ||
          accuracy < 0 || accuracy > 100)
      ) {
        return res.status(400).json({
          success: false,
          message: "GPS accuracy is insufficient."
        });
      }

      if (
        capturedAt !== undefined &&
        (!Number.isSafeInteger(capturedAt) ||
          capturedAt < Date.now() - 60000 ||
          capturedAt > Date.now() + 10000)
      ) {
        return res.status(400).json({
          success: false,
          message: "Please provide a fresh GPS location."
        });
      }

      if (
        typeof latitude !== "number" ||
        typeof longitude !== "number" ||
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        latitude < -90 ||
        latitude > 90 ||
        longitude < -180 ||
        longitude > 180
      ) {
        return res.status(400).json({
          success: false,
          message: "Please provide valid GPS coordinates."
        });
      }

      const actorId = req.user.userId;

      const order = await Order.findOne({
        orderId: req.params.orderId,
        riderId: actorId
      });

      if (!order) {
        return res.status(404).json({
          success: false,
          message: "Assigned order not found."
        });
      }

      const profile = await RiderProfile.findOne({
        userId: actorId,
        accountStatus: "ACTIVE"
      });

      if (!profile || !sameStore(order, profile)) {
        return res.status(403).json({
          success: false,
          message: "Active store assignment required."
        });
      }

      if (
        order.status !== "Out for Delivery" ||
        (
          order.riderAssignmentStatus != null &&
          order.riderAssignmentStatus !== "PICKED_UP"
        )
      ) {
        return res.status(409).json({
          success: false,
          message: "GPS updates require an active delivery."
        });
      }

      if (
        order.paymentMethod === payments.online &&
        (
          order.paymentStatus !== "Paid" ||
          !order.paidAt
        )
      ) {
        return res.status(409).json({
          success: false,
          message: "Verified payment is required."
        });
      }

      const previousUpdate = new Date(
        order.riderLocation?.updatedAt || 0
      ).getTime();

      if (Date.now() - previousUpdate < 5000) {
        return res.status(429).json({
          success: false,
          message: "Please wait before updating GPS."
        });
      }

      const riderLocation = {
        latitude,
        longitude,
        updatedAt: new Date()
      };

      const result = await Order.updateOne(
        {
          _id: order._id,
          riderId: actorId,
          status: "Out for Delivery",
          __v: order.__v,
          riderAssignmentStatus:
            order.riderAssignmentStatus ?? null,
          "store.branchId": order.store.branchId,
          "store.organizationId": order.store.organizationId,
          paymentMethod: order.paymentMethod,
          ...(order.paymentMethod === payments.online
            ? {
                paymentStatus: "Paid",
                paidAt: { $ne: null }
              }
            : {})
        },
        {
          $set: { riderLocation },
          $inc: { __v: 1 }
        },
        {
          runValidators: true
        }
      );

      if (result.modifiedCount !== 1) {
        return res.status(409).json({
          success: false,
          message: "Delivery changed. Please refresh."
        });
      }

      return res.status(200).json({
        success: true,
        message: "Rider location updated successfully.",
        riderLocation
      });

    } catch (error) {
      console.error("Rider Location Error:", error.name);

      return res.status(500).json({
        success: false,
        message: "Unable to update rider location."
      });
    }
  }
);

// =================================
// ADMIN - GET ALL ORDERS
// =================================

router.get(
  "/",
  protect,
  authorize("admin", "superadmin"),
  async (req, res) => {
    try {
      const stores = await getAuthorizedStores(
        req.user, "VIEW_ORDERS", {allowSuperAdmin:true}
      );

      const filter = req.user.role === "superadmin"
        ? {}
        : {$or: stores.length
            ? stores.map(store => ({
                "store.branchId":store._id,
                "store.organizationId":store.organizationId,
              }))
            : [{_id:null}]};

      const orders = await Order.find(filter)
        .sort({createdAt:-1});

      res.status(200).json({
        success: true,
        totalOrders: orders.length,
        orders,
      });

    } catch (error) {
      console.error("Get All Orders Error:", error);

      res.status(500).json({
        success: false,
        message: "Unable to fetch orders.",
      });
    }
  }
);

// =================================
// ADMIN - UPDATE ORDER STATUS
// =================================

router.patch(
  "/:orderId/status",
  protect,
  authorize("admin", "superadmin"),
  async (req, res) => {
    try {
      const { status } = req.body;

      const allowedStatuses = [
        "Order Placed",
        "Confirmed",
        "Packed",
        "Out for Delivery",
        "Delivered",
        "Cancelled",
      ];

      if (!allowedStatuses.includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid order status.",
        });
      }

      const updatedOrder = await Order.findOne({
        orderId: req.params.orderId,
      });

      if (!updatedOrder) {
        return res.status(404).json({
          success: false,
          message: "Order not found.",
        });
      }

      if (
        (updatedOrder.paymentMethod === payments.online && status === "Cancelled") ||
        updatedOrder.status === payments.waiting ||
        updatedOrder.status === "Cancelled" ||
        updatedOrder.status === "Delivered"
      ) {
        return res.status(400).json({
          success: false,
          message: "This order is already completed or cancelled.",
        });
      }

      if (req.user.role !== "superadmin") {
        const store = await assertStoreAccess(
          req.user,
          updatedOrder.store?.branchId,
          status === "Packed" ? "MANAGE_PACKING" : "MANAGE_ORDERS"
        );

        if (String(store.organizationId) !==
            String(updatedOrder.store?.organizationId)) {
          return res.status(403).json({
            success:false,
            message:"Order belongs to another store.",
          });
        }
      }

      const previousStatus = updatedOrder.status;

      validateTransition({
        currentStatus: previousStatus,
        nextStatus: status,
        role: req.user.role,
        riderAssigned: Boolean(updatedOrder.riderId),
        onlinePayment: updatedOrder.paymentMethod === payments.online,
        paymentVerified:
          updatedOrder.paymentStatus === "Paid" &&
          Boolean(updatedOrder.paidAt)
      });

      updatedOrder.status = status;

      if (status === "Cancelled") {
        updatedOrder.cancelledAt = new Date();
        updatedOrder.cancellationReason = "Cancelled by admin.";
      }

      updatedOrder.statusHistory.push({
        status,
        message: `Your order status has been updated to ${status}.`,
        updatedAt: new Date(),
      });

      if (status === "Cancelled") {
        await cancelWithStock(updatedOrder, [previousStatus]);
      } else {
        const result = await Order.updateOne(
          {
            _id: updatedOrder._id,
            status: previousStatus,
            __v: updatedOrder.__v
          },
          {
            $set: { status },
            $inc: { __v: 1 },
            $push: {
              statusHistory: updatedOrder.statusHistory.at(-1)
            }
          },
          { runValidators: true }
        );

        if (result.modifiedCount !== 1) {
          return res.status(409).json({
            success: false,
            message: "Order changed. Please refresh."
          });
        }
      }

      const freshOrder = await Order.findById(updatedOrder._id);
      if (freshOrder) await sendOrderUpdate(freshOrder, freshOrder.userId, freshOrder.status, freshOrder.status);

      res.status(200).json({
        success: true,
        message: "Order status updated successfully!",
        order: freshOrder,
      });

    } catch (error) {
      if ([400,403,409].includes(error.status)) {
        return res.status(error.status).json({
          success:false,message:error.message,
        });
      }

      console.error("Update Order Error:", error);

      res.status(500).json({
        success: false,
        message: "Unable to update order status.",
      });
    }
  }
);

// =================================
// EXPORT ROUTER
// =================================

async function cancelWithStock(order, allowed=["Order Placed","Confirmed","Packed","Out for Delivery"]) {
  await mongoose.connection.transaction(async session=>{
    const result=await Order.updateOne({_id:order._id,status:{$in:allowed},
        paidAt:null,paymentMethod:{$ne:payments.online}},
      {$inc:{__v:1},$set:{status:"Cancelled",cancelledAt:order.cancelledAt,cancellationReason:order.cancellationReason},
       $push:{statusHistory:order.statusHistory.at(-1)}},{session});
    commerce.check(result.modifiedCount,"Order has changed.");
    await commerce.moveStock(order,1,session);
  });
}

payments.install(router,{Order,Product,protect,authorize});
module.exports = router;
