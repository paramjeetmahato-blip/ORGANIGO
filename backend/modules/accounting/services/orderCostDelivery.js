"use strict";
// Private delivery evidence reader. This does not grant general journal access.
const mongoose=require("mongoose");
const {identity,total}=require("./orderCostPlan");
const {requireTransaction}=require("../../inventory/services/stockMovements");
const guard=()=>{if(!require("./orderCostReservations").enabled())fail("Delivery costing is not enabled.");};
const same=(a,b)=>String(a)===String(b);
const oid=v=>new mongoose.Types.ObjectId(v);
const db=name=>mongoose.connection.db.collection(name);
const fail=message=>{throw Object.assign(Error(message),{status:409,clientStatus:409});};
async function readDelivery({orderId,actorId,session}){
 guard();requireTransaction(session);
 if(!mongoose.isObjectIdOrHexString(orderId)||!mongoose.isObjectIdOrHexString(actorId))fail("Invalid delivery identity.");
 const _id=oid(orderId),actor=oid(actorId),opt={session};
 const reservation=await db("ordercostreservations").findOne({_id},opt);
 if(!reservation)return null;
 // Commit under the same company lock used by purchases and reservation.
 await require("./postingEngine").lockCompanyFinance(reservation.organizationId,session);
 const order=await db("orders").findOne({_id,riderId:actor,status:"Delivered",paymentStatus:"Paid",riderAssignmentStatus:"COMPLETED"},opt);
 if(!order||!(order.paidAt instanceof Date)||!Number.isFinite(order.paidAt.getTime())||!(order.riderCompletedAt instanceof Date)||
    !Number.isFinite(order.riderCompletedAt.getTime())||order.riderCompletedAt.getTime()>Date.now()||
    reservation.state!=="RESERVED")fail("Verified completed delivery with active cost reservation required.");
 const scope=identity(order);
 if(!same(reservation.organizationId,scope.organizationId)||!same(reservation.branchId,scope.branchId)||
    !Array.isArray(reservation.lines)||reservation.lines.length!==scope.items.length||
    total(reservation.lines)!==reservation.totalPaise||reservation.journalId!=null)fail("Reservation identity changed.");
 const companyId=reservation.organizationId,branchId=reservation.branchId;
 const active=await db("users").findOne({_id:actor,role:"rider",isActive:true},opt);
 const assignment=await db("riderprofiles").findOne({userId:actor,organizationId:companyId,branchId,accountStatus:"ACTIVE"},opt);
 const own=await db("branches").findOne({_id:branchId,organizationId:companyId,branchType:"OWN",isActive:true},opt);
 if(!active||!assignment||!own)fail("Active scoped rider and own branch required.");
 const lines=new Map(reservation.lines.map(l=>[String(l.productId),l]));
 if(lines.size!==scope.items.length)fail("Duplicate reservation identity.");
 for(const item of scope.items){
  const l=lines.get(item.productId);
  if(!l||l.unit!==item.unit||l.quantity!==item.quantity||!mongoose.isObjectIdOrHexString(l.inventoryId)||!mongoose.isObjectIdOrHexString(l.movementId))fail("Order/reservation quantity mismatch.");
  const movement=await db("stockmovements").findOne({_id:l.movementId,organizationId:companyId,branchId,productId:l.productId,variantId:null,
   referenceId:_id,referenceType:"ORDER",movementType:"ORDER",stockUnit:l.unit,quantity:l.quantity},opt);
  const inventory=await db("inventories").findOne({_id:l.inventoryId,organizationId:companyId,branchId,productId:l.productId,variantId:null,stockUnit:l.unit,financeStockHold:true},opt);
  if(!inventory||!movement||!Number.isSafeInteger(movement.previousStock)||!Number.isSafeInteger(movement.newStock)||movement.previousStock-movement.newStock!==l.quantity)
   fail("Cost reservation movement evidence is missing.");
 }
 return {orderId:_id,companyId,branchId,actorId:actor,totalPaise:reservation.totalPaise,postedAt:order.riderCompletedAt};
}
async function finishDelivery(delivery,journal,session){
 guard();requireTransaction(session);
 if((delivery.totalPaise>0)!==Boolean(journal?.id))fail("Delivery journal is missing.");
 if(journal){
  const saved=await db("financejournals").findOne({_id:journal.id,companyId:delivery.companyId,branchId:delivery.branchId,
   source:"ORDER_COGS",reference:"COGS-"+String(delivery.orderId),postedBy:delivery.actorId,
   postingDate:delivery.postedAt,voucherNumber:journal.voucherNumber},{session});
  if(!saved||saved.lines.length!==2||!saved.lines.some(l=>l.debitPaise===delivery.totalPaise&&l.creditPaise===0)||
     !saved.lines.some(l=>l.creditPaise===delivery.totalPaise&&l.debitPaise===0))fail("Persisted delivery journal evidence is missing.");
 }
 const result=await db("ordercostreservations").updateOne({_id:delivery.orderId,organizationId:delivery.companyId,
  branchId:delivery.branchId,state:"RESERVED",totalPaise:delivery.totalPaise},
  {$set:{state:"DELIVERED",deliveredAt:delivery.postedAt,deliveredBy:delivery.actorId,
   journalId:journal?.id??null,voucherNumber:journal?.voucherNumber??null}}, {session});
 if(result.matchedCount!==1)fail("Delivery cost state changed.");
}
module.exports={readDelivery,finishDelivery};
