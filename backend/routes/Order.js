const express = require("express");
const router = express.Router();
const payments = require("../config/payments");
const mongoose = require("mongoose");

const Product = require("../models/Product");
const Order = require("../models/Order");
const User = require("../models/User");
const commerce = require("../config/commerce");
const {businessId} = require("../utils/businessId");

const { protect, authorize } = require("../middleware/auth");

const RiderProfile = require("../models/RiderProfile");

const {
  getAuthorizedStores,
  assertStoreAccess,
  sameStore,
} = require("../middleware/storeAccess");

// =================================
// PLACE NEW ORDER - CUSTOMER ONLY
// SECURE ADDRESS, PRICE, STOCK & DELIVERY
// =================================

router.post("/", protect, authorize("customer"), async (req, res) => {
  let session;

  try {
    session = await mongoose.startSession();

    const {
      customer,
      location,
      items,
      mapLink,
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
    const quantities = new Map();

    for (const item of items) {
      const productId = String(item?.productId || "").toLowerCase();
      const quantity = item?.quantity;

      if (
        !/^[0-9a-fA-F]{24}$/.test(productId) ||
        !Number.isInteger(quantity) ||
        quantity < 1 ||
        quantity > 100
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid product or quantity.",
        });
      }

      const totalQuantity = (quantities.get(productId) || 0) + quantity;

      if (totalQuantity > 100) {
        return res.status(400).json({
          success: false,
          message: "Maximum quantity per product is 100.",
        });
      }

      quantities.set(productId, totalQuantity);
    }

    let savedOrder, savedOrders;

    await session.withTransaction(async () => {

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

        const lat = Number(location?.latitude);
        const lng = Number(location?.longitude);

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
        cart.items.every(i=>quantities.get(String(i.productId))===i.quantity),"Your cart changed. Review your items.");
      const plan=await require("../config/marketplace").quote(cart.items,shop,orderLocation,req.body.extras,session);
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
        await commerce.moveStock({store,items:orderItems},-1,session);
        const initialStatus = online ? payments.waiting : "Order Placed";
        const newOrder = new Order({

          userId: user._id,

          selectedAddressId: verifiedAddressId,

          orderId: split ? checkoutGroup+"-"+(index+1) : checkoutGroup,
          checkoutGroup, deliveryIndex:index+1, deliveryCount:plan.groups.length,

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

          mapLink: typeof mapLink === "string" ? mapLink : "",

          orderDate: new Date(),
        });

        newOrder.invoiceId=businessId("invoice",newOrder._id);
        const createdOrders = await Order.create(
          [newOrder],
          { session }
        );

        savedOrders.push(createdOrders[0]);
      }
      cart.items=[];
      await cart.save({session});
      savedOrder = savedOrders[0];
    });

    return res.status(201).json({
      success: true,
      message: "Order placed successfully!",
      ...(savedOrders.length>1 && {checkoutGroup:savedOrder.checkoutGroup,orders:savedOrders,total:req.body.expectedTotal}),
      order: online ? {orderId:savedOrder.orderId, status:savedOrder.status, total:savedOrder.total} : savedOrder,
    });

  } catch (error) {

    console.error("Place Order Error:", error);

    return res.status(400).json({
      success: false,
      message: error.customerMessage || (error.name==="Error" ? error.message : "Unable to place your order. Refresh and retry."),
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

      await cancelWithStock(order, cancellableStatuses);

      res.status(200).json({
        success: true,
        message: "Your order has been cancelled successfully.",
        order,
      });

    } catch (error) {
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
        "MANAGE_ORDERS",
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

      if (["Cancelled", "Delivered", payments.waiting].includes(order.status)) {
        return res.status(400).json({
          success: false,
          message: "Cannot assign a rider to this order.",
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
        "MANAGE_ORDERS"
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

      order.riderId = rider._id;
      order.riderName = rider.name;
      order.riderPhone = rider.phone;
      order.riderAssignedAt = new Date();

      order.statusHistory.push({
        status: order.status,
        message: `Delivery assigned to ${rider.name}.`,
        updatedAt: new Date(),
      });

      await order.save();

      res.status(200).json({
        success: true,
        message: "Rider assigned successfully!",
        order,
      });

    } catch (error) {
      if (error.status === 403 || error.status === 400) {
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
      const orders = await Order.find({
        riderId: req.user.userId,
      }).sort({ createdAt: -1 });

      res.status(200).json({
        success: true,
        totalOrders: orders.length,
        orders,
      });

    } catch (error) {
      console.error("Rider Orders Error:", error);

      res.status(500).json({
        success: false,
        message: "Unable to fetch assigned orders.",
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

      order.status = status;

      order.statusHistory.push({
        status,
        message:
          status === "Delivered"
            ? "Your order has been delivered successfully."
            : "Your order is out for delivery.",
        updatedAt: new Date(),
      });

      await order.save();

      res.status(200).json({
        success: true,
        message: "Delivery status updated successfully!",
        order,
      });

    } catch (error) {
      console.error("Rider Status Error:", error);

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
      const { latitude, longitude } = req.body;

      const lat = Number(latitude);
      const lng = Number(longitude);

      if (
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        lat < -90 ||
        lat > 90 ||
        lng < -180 ||
        lng > 180
      ) {
        return res.status(400).json({
          success: false,
          message: "Please provide valid GPS coordinates.",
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

      if (order.status !== "Out for Delivery") {
        return res.status(400).json({
          success: false,
          message: "GPS updates are allowed during delivery only.",
        });
      }

      order.riderLocation = {
        latitude: lat,
        longitude: lng,
        updatedAt: new Date(),
      };

      await order.save();

      res.status(200).json({
        success: true,
        message: "Rider location updated successfully.",
        riderLocation: order.riderLocation,
      });

    } catch (error) {
      console.error("Rider Location Error:", error);

      res.status(500).json({
        success: false,
        message: "Unable to update rider location.",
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
          "MANAGE_ORDERS"
        );

        if (String(store.organizationId) !==
            String(updatedOrder.store?.organizationId)) {
          return res.status(403).json({
            success:false,
            message:"Order belongs to another store.",
          });
        }
      }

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

      if(status==="Cancelled") await cancelWithStock(updatedOrder);
      else await updatedOrder.save();

      res.status(200).json({
        success: true,
        message: "Order status updated successfully!",
        order: updatedOrder,
      });

    } catch (error) {
      if ([400,403].includes(error.status)) {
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