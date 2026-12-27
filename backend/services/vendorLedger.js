const mongoose=require("mongoose");
const Branch=require("../models/Branch");
const Order=require("../models/Order");
const ref={type:mongoose.Schema.Types.ObjectId,required:true};
const amount={type:Number,required:true,min:0,validate:Number.isSafeInteger};
const schema=new mongoose.Schema({
  _id:ref,branchId:ref,organizationId:ref,orderNumber:String,fixedPaise:Number,rateBps:Number,revision:Number,
  net:amount,commission:amount,due:amount,transfer:String,recordedAt:Date
},{timestamps:true});
schema.index({branchId:1,_id:-1});
const Entry=mongoose.model("VendorEntry",schema);
const Transfer=mongoose.model("VendorTransfer",new mongoose.Schema({
  _id:String,branchId:ref,organizationId:ref,actor:ref,entries:[ref],total:amount
},{timestamps:true}));
const History=mongoose.model("VendorTermsChange",new mongoose.Schema({
  organizationId:ref,action:String,from:String,to:String,fields:[String],branchId:ref,actor:ref,previousRate:Number,rateBps:Number,category:String,revision:Number
},{timestamps:true}));

function amounts({subtotal,discount},bps){
  if(![subtotal,discount,bps].every(n=>Number.isSafeInteger(n)&&n>=0)||
    discount>subtotal||bps>10000)throw Error("Invalid vendor terms.");
  const net=subtotal-discount;
  const commission=Number((BigInt(net)*BigInt(bps)+5000n)/10000n);
  return {net,commission,due:net-commission};
}
async function capture(order,session){
  if(!order.store?.branchId)return;
  if(!session?.inTransaction())throw Error("Checkout transaction required.");
  const {branchId,organizationId}=order.store;
  const branch=await Branch.findOne({_id:branchId,organizationId}).select("branchType +fixedPaise +commissionBps +termsRevision").session(session).lean();
  if(!branch)throw Error("Store unavailable.");
  if(branch.branchType!=="PARTNER")return;
  const rateBps=branch.commissionBps??null;
  const snapshot=amounts(order.charges,rateBps??0);
  if(branch.fixedPaise!=null){
    snapshot.commission=Math.min(snapshot.net,branch.fixedPaise);
    snapshot.due=snapshot.net-snapshot.commission;
  }
  await Entry.create([{_id:order._id,branchId,organizationId,orderNumber:order.orderId,
    rateBps,revision:branch.termsRevision||0,fixedPaise:branch.fixedPaise,...snapshot}],{session});
}
function state(entry,order){
  if(entry.transfer)return "Recorded";
  if(!order||order.refundStatus||order.refundId||order.status==="Cancelled")return "Excluded";
  if(entry.rateBps==null)return "Unpriced";
  if(order.paymentMethod!=="Cash on Delivery")return "Sandbox";
  if(!entry.due)return "No balance";
  return order.status==="Delivered"&&order.paymentStatus==="Paid"&&order.paidAt?"Ready":"Pending";
}
async function statusRows(entries,session=null){
  const orders=await Order.find({_id:{$in:entries.map(e=>e._id)}})
    .select("store.branchId store.organizationId paymentMethod paymentStatus paidAt status refundId refundStatus")
    .session(session).lean();
  const map=new Map(orders.map(o=>[String(o._id),o]));
  return entries.map(e=>{
    const order=map.get(String(e._id));
    const match=order&&String(order.store?.branchId)===String(e.branchId)&&
      String(order.store?.organizationId)===String(e.organizationId);
    return {id:e._id,number:e.orderNumber,net:e.net,commission:e.rateBps==null?null:e.commission,
      due:e.rateBps==null?null:e.due,fixedPaise:e.fixedPaise,rateBps:e.rateBps,state:state(e,match?order:null),
      createdAt:e.createdAt,transfer:e.transfer,recordedAt:e.recordedAt};
  });
}
module.exports={amounts,capture,statusRows,Entry,Transfer,History};