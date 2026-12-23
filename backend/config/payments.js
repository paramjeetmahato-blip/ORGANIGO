const { randomUUID } = require("node:crypto");
const {getAuthorizedStores}=require("../middleware/storeAccess");

async function staffScope(
  user,permission,authorizeStores = getAuthorizedStores
) {
  if(user.role==="superadmin") return {};
  const stores=await authorizeStores(user,permission);
  return {$or:stores.length
    ? stores.map(store=>({
        "store.branchId":store._id,
        "store.organizationId":store.organizationId,
      }))
    : [{_id:null}]};
}

const online = "Cashfree Sandbox";
const waiting = "Awaiting Payment";
const pending = "Pending online";
const duration = 30 * 60 * 1000;

function enabled(db) {
  return Boolean(db === "organigo_testing" && process.env.CASHFREE_SANDBOX_APP_ID &&
    process.env.CASHFREE_SANDBOX_SECRET && process.env.CASHFREE_SANDBOX_ENABLED === "true");
}

async function gateway(order, create) {
  const headers = {
    "x-client-id": process.env.CASHFREE_SANDBOX_APP_ID,
    "x-client-secret": process.env.CASHFREE_SANDBOX_SECRET,
    "x-api-version": "2026-01-01",
    "Content-Type": "application/json"
  };
  const options = { headers, signal:AbortSignal.timeout(10000), redirect:"error" };
  if (create) {
    options.method = "POST";
    headers["x-idempotency-key"] = order.checkoutKey;
    options.body = JSON.stringify({
      order_id:order.orderId, order_amount:order.total, order_currency:"INR",
      order_expiry_time:order.paymentExpiresAt.toISOString().replace(/\.\d{3}Z$/, "+00:00"),
      customer_details:{customer_id:order.orderId, customer_phone:"9898989898"}
    });
  }
  const url = "https://sandbox.cashfree.com/pg/orders" + (create ? "" : "/"+encodeURIComponent(order.orderId));
  const res = await fetch(url,options);
  const data = await res.json();
  if (!create && res.status===404 && ["order_not_found","order_id_not_found"].includes(data.code)) return null;
  if (create && res.status===409) return gateway(order,false);
  if (!res.ok) throw new Error("Gateway unavailable");
  return data;
}

function verifiedStatus(order,data) {
  if (!data || data.order_id!==order.orderId || data.order_currency!=="INR" ||
      Number(data.order_amount)!==order.total || !data.cf_order_id) throw new Error("Order mismatch");
  return data.order_status;
}

function cashFilter(orderId) {
  return { orderId, status:"Delivered", paymentMethod:{$in:["Cash on Delivery","COD"]},
    paymentStatus:{$in:["Pending","Pending - Cash on Delivery"]}, paidAt:null, paymentReference:null };
}

function install(router,{
  Order,Product,protect,authorize,
  authorizeStores = getAuthorizedStores
}) {
  const admin = authorize("admin","superadmin");
  const available = () => enabled(Order.db.name);
  require("./refunds").install(router,{Order,protect,authorize,available,gateway,verifiedStatus,online});
  router.get("/payment-options", (_req,res)=>res.json({sandbox:available()}));
  router.post("/:orderId/collect",protect,admin,async(req,res)=>{
    res.set("Cache-Control","no-store");

    try {
      if (
        typeof req.params.orderId !== "string" ||
        !req.params.orderId.trim() ||
        req.params.orderId.length > 150
      ) {
        return res.status(400).json({
          message:"Invalid order ID."
        });
      }
      const updated = await Order.findOneAndUpdate({
        ...cashFilter(req.params.orderId),
        ...await staffScope(req.user,"MANAGE_ACCOUNTS",authorizeStores),
      },{
        $set:{paymentStatus:"Paid", paidAt:new Date(), collectedBy:req.user.userId,
          paymentReference:"COD-"+randomUUID()},
        $inc:{__v:1}
      }, {returnDocument: "after",runValidators:true}).select("orderId paymentReference");
      if (!updated) return res.status(409).json({message:"Only delivered, unpaid COD orders can be collected."});
      res.json({success:true,message:"Cash recorded for "+updated.orderId,receipt:updated.paymentReference});
    } catch {res.status(500).json({message:"Could not record cash. Refresh and check the receipt."});}
  });

  async function sync(order,start=false) {
    const filter = {_id:order._id,paymentMethod:online,status:waiting,paymentStatus:pending};
    const expired = Date.now() >= order.paymentExpiresAt.getTime();
    // Never release an initiated payment solely on a local timeout.
    if (start && !expired && !order.paymentStartedAt) {
      const changed=await Order.updateOne({...filter,paymentStartedAt:null,paymentExpiresAt:{$gt:new Date()}},
        {$set:{paymentStartedAt:new Date()}});
      if (!changed.modifiedCount) return {message:"Checkout changed. Refresh and retry."};
      order.paymentStartedAt=new Date();
    }
    if (!order.paymentStartedAt && !expired) return {message:"Checkout has not started yet."};
    if (!order.paymentStartedAt) filter.paymentStartedAt=null;
    const data = order.paymentStartedAt ? await gateway(order,start && !expired) : null;
    const state = !data && expired ? "EXPIRED" : verifiedStatus(order,data);
    if (state==="PAID") {
      await Order.updateOne(filter,{
        $set:{paymentStatus:"Paid",paidAt:new Date(),paymentReference:"CF-TEST-"+data.cf_order_id,status:"Order Placed"},
        $push:{statusHistory:{status:"Order Placed",message:"Test payment verified."}}
      });
      return {message:"Sandbox payment verified."};
    }
    if (["EXPIRED","TERMINATED"].includes(state)) {
      await Order.db.transaction(async session=>{
        const result=await Order.updateOne(filter,{
          $set:{status:"Cancelled",paymentStatus:"Expired",cancelledAt:new Date(),cancellationReason:"Payment expired"},
          $push:{statusHistory:{status:"Cancelled",message:"Payment expired. Stock released."}}
        },{session});
        if (result.modifiedCount && order.store?.branchId) await require("./commerce").moveStock(order,1,session);
        else if (result.modifiedCount) {
          for (const item of order.items) {
            const stock=await Product.updateOne({_id:item.productId},{$inc:{stock:item.quantity}},{session});
            if (!stock.matchedCount) throw new Error("Stock release failed");
          }
        }
      });
      return {message:"Payment expired. Please place a new order."};
    }
    return {message:"Payment pending. Check again from My Orders.",
      sessionId:start && state==="ACTIVE" ? data.payment_session_id : undefined};
  }

  router.post("/:orderId/payment/:operation",protect,authorize("customer","admin","superadmin"), async(req,res)=>{
    res.set("Cache-Control","no-store");
    const {orderId,operation} = req.params;
    const customer = req.user.role==="customer";
    if (!available() || !(operation==="check" || (customer && operation==="start"))) {
      return res.status(403).json({message:"Test checkout is unavailable."});
    }
    try {
      const order=await Order.findOne({orderId,paymentMethod:online,...(customer
        ? {userId:req.user.userId}
        : await staffScope(req.user,"VIEW_ACCOUNTS"))}).select("+checkoutKey");
      if (!order) return res.status(404).json({message:"Order not found."});
      if (order.status!==waiting) return res.json({message:"Payment status: "+order.paymentStatus});
      return res.json(await sync(order,operation==="start"));
    } catch {
      return res.status(502).json({message:"Unable to confirm payment. Retry from My Orders or contact the store."});
    }
  });

  // Reconcile orders even when the buyer closes the payment popup or the app restarts.
  let checking=false;
  const timer=setInterval(async()=>{
    if (checking || !available() || Order.db.readyState!==1) return;
    checking=true;
    try {
      const queue=Order.find({paymentMethod:online,status:waiting,paymentStatus:pending})
        .select("orderId total paymentExpiresAt paymentStartedAt items.productId items.quantity store").cursor();
      for await (const order of queue) {
        try { await sync(order); } catch { console.warn("Payment check deferred",order.orderId); }
      }
    } catch { console.warn("Payment reconciliation deferred"); }
    finally { checking=false; }
  },60000);
  timer.unref();
  return timer;
}

module.exports = {install,enabled,cashFilter,verifiedStatus,online,waiting,pending,duration};
