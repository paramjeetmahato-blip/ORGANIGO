const {randomUUID}=require("node:crypto");
const {businessId}=require("../utils/businessId");
function verifiedRefund(order,data) {
  if(!data || data.order_id!==order.orderId || data.refund_id!==order.refundId ||
    data.refund_currency!=="INR" || Number(data.refund_amount)!==order.total || !data.cf_refund_id ||
    !["SUCCESS","PENDING","ONHOLD","FAILED","CANCELLED"].includes(data.refund_status))
    throw new Error("Refund mismatch");
  return data.refund_status;
}

async function refundRequest(order,create) {
  const url="https://sandbox.cashfree.com/pg/orders/"+encodeURIComponent(order.orderId)+"/refunds";
  const headers={"x-client-id":process.env.CASHFREE_SANDBOX_APP_ID,
    "x-client-secret":process.env.CASHFREE_SANDBOX_SECRET,"x-api-version":"2026-01-01","Content-Type":"application/json"};
  if(create) headers["x-idempotency-key"]=order.refundKey;
  const response=await fetch(create?url:url+"/"+encodeURIComponent(order.refundId),{
    headers,method:create?"POST":"GET",redirect:"error",signal:AbortSignal.timeout(10000),
    body:create?JSON.stringify({refund_id:order.refundId,refund_amount:order.total,refund_note:"Full sandbox refund"}):undefined
  });
  if(!create && response.status===404 && order.refundStatus==="REQUESTED") return refundRequest(order,true);
  if(!response.ok) throw new Error("Refund not confirmed");
  return verifiedRefund(order,await response.json());
}

function install(router,{Order,protect,authorize,available,gateway,verifiedStatus,online}){
  router.post("/:orderId/refund",protect,authorize("superadmin"),async(req,res)=>{
    if(!available()) return res.status(403).json({message:"Sandbox disabled."});
    try {
      const filter={orderId:req.params.orderId,paymentMethod:online,paymentStatus:"Paid",status:"Delivered"};
      let order=await Order.findOne(filter).select("+refundKey");
      if(!order) return res.status(409).json({message:"Only paid, delivered sandbox orders qualify."});
      const source=await gateway(order,false);
      if(verifiedStatus(order,source)!=="PAID" || order.paymentReference!=="CF-TEST-"+source.cf_order_id)
        throw new Error("Payment mismatch");
      const create=!order.refundId;
      if(create) {
        order=await Order.findOneAndUpdate({...filter,refundId:null},{$set:{
          refundId:businessId("refund",order._id),refundKey:randomUUID(),refundStatus:"REQUESTED",refundBy:req.user.userId
        }},{returnDocument: "after"}).select("+refundKey");
        if(!order) return res.status(409).json({message:"Refresh refund status."});
      }
      const status=await refundRequest(order,create);
      const fields={refundStatus:status};
      if(status==="SUCCESS") Object.assign(fields,{paymentStatus:"Refunded",refundedAt:new Date()});
      await Order.updateOne({...filter,refundId:order.refundId,refundStatus:order.refundStatus},{$set:fields});
      res.json({message:"Sandbox refund · "+status});
    } catch {res.status(502).json({message:"Refund unverified. Refresh and check this refund again."});}
  });
}
module.exports={install,verifiedRefund};
