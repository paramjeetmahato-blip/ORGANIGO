"use strict";
const {identity}=require("./orderCostPlan");
const key=v=>String(v),whole=v=>Number.isSafeInteger(v)&&v>=0;
const positive=v=>whole(v)&&v>0;
function reconcile(data,{expected,expectedMoves,journals,used,proofIds,issue}){
 let reserved=0n,delivered=0n;
 const orders=new Map((data.orders??[]).map(o=>[key(o._id),o])),moves=new Map(data.movements.map(m=>[key(m._id),m]));
 const ids=new Set();
 for(const row of data.reservations??[]){
  const id=key(row._id),order=orders.get(id);
  if(ids.has(id)||!["RESERVED","RELEASED","DELIVERED"].includes(row.state)||!whole(row.totalPaise)||!Array.isArray(row.lines)||!row.lines.length||row.lines.length>500||
   row.lines.some(l=>!l||!positive(l.quantity)||!whole(l.amountPaise))||
   new Set(row.lines.map(l=>key(l.inventoryId))).size!==row.lines.length||
   row.lines.reduce((n,l)=>n+BigInt(l.amountPaise),0n)!==BigInt(row.totalPaise)){
   issue("INVALID_ORDER_RESERVATION",id);continue;
  }
  ids.add(id);
  let scope;
  try{scope=identity(order);}catch{issue("ORDER_RESERVATION_MISMATCH",id);}
  const stateOk=row.state==="DELIVERED"?order?.status==="Delivered"&&order.paymentStatus==="Paid"&&order.riderAssignmentStatus==="COMPLETED"&&
   key(order.riderId)===key(row.deliveredBy)&&order.riderCompletedAt instanceof Date&&row.deliveredAt instanceof Date&&
   order.riderCompletedAt.getTime()===row.deliveredAt.getTime():row.state==="RELEASED"?order?.status==="Cancelled":
   ["Order Placed","Confirmed","Packed","Out for Delivery"].includes(order?.status);
  if(!stateOk||!scope||key(row.organizationId)!==scope.organizationId||key(row.branchId)!==scope.branchId||row.lines.length!==scope.items.length||
     row.lines.some(l=>!scope.items.some(i=>key(l.productId)===i.productId&&l.unit===i.unit&&l.quantity===i.quantity)))issue("ORDER_RESERVATION_MISMATCH",id);
  const releases=new Map((Array.isArray(row.releaseMovements)?row.releaseMovements:[]).map(m=>[key(m.inventoryId),m.movementId]));
  if(row.state==="RELEASED"?releases.size!==row.lines.length:releases.size!==0)issue("ORDER_MOVEMENT_MISMATCH",id);
  for(const l of row.lines){
   const inv=key(l.inventoryId),e=expected.get(inv);
   if(!e||e.branchId!==key(row.branchId)||e.productId!==key(l.productId)||e.unit!==l.unit){issue("INVENTORY_IDENTITY_MISMATCH",inv);continue;}
   function movement(moveId,direction){
    const m=moves.get(key(moveId));
    if(!m||expectedMoves.has(key(moveId))||key(m.branchId)!==key(row.branchId)||key(m.productId)!==key(l.productId)||m.variantId!=null||
      key(m.referenceId)!==id||m.referenceType!=="ORDER"||m.movementType!==(direction===-1?"ORDER":"ORDER_CANCELLATION")||
      m.quantity!==l.quantity||m.stockUnit!==l.unit||!whole(m.previousStock)||!whole(m.newStock)||m.newStock-m.previousStock!==direction*l.quantity){
      issue("ORDER_MOVEMENT_MISMATCH",inv);return;
    }
    expectedMoves.set(key(moveId),true);
   }
   movement(l.movementId,-1);e.orderMoves=(e.orderMoves??0)+1;
   if(row.state==="RELEASED"){movement(releases.get(inv),1);e.orderMoves++;}
   else{e.quantity-=BigInt(l.quantity);e.cost-=BigInt(l.amountPaise);}
  }
  if(row.state==="RESERVED")reserved+=BigInt(row.totalPaise);
  if(row.state==="DELIVERED"){
   delivered+=BigInt(row.totalPaise);
   if(row.totalPaise){
    const j=journals.get(key(row.journalId)),actual=Array.isArray(j?.lines)?j.lines:[];
    const debit=data.accounts["5000"],credit=data.accounts["1100"];
    if(!j||used.has(key(row.journalId))||j.source!=="ORDER_COGS"||j.reference!=="COGS-"+id||j.hasProof!==false||proofIds.has(key(row.journalId))||
     key(j.branchId)!==key(row.branchId)||key(j.postedBy)!==key(row.deliveredBy)||j.voucherNumber!==row.voucherNumber||
     !(j.postingDate instanceof Date)||!(row.deliveredAt instanceof Date)||j.postingDate.getTime()!==row.deliveredAt.getTime()||
     actual.length!==2||!debit||!credit||!actual.some(l=>key(l.accountId)===key(debit)&&l.debitPaise===row.totalPaise&&l.creditPaise===0)||
     !actual.some(l=>key(l.accountId)===key(credit)&&l.creditPaise===row.totalPaise&&l.debitPaise===0))issue("ORDER_COGS_JOURNAL_MISMATCH",id);
    used.add(key(row.journalId));
   }else if(row.journalId!=null||row.voucherNumber!=null)issue("ORDER_COGS_JOURNAL_MISMATCH",id);
  }else if(row.journalId!=null||row.voucherNumber!=null)issue("ORDER_COGS_JOURNAL_MISMATCH",id);
 }
 return {reserved,delivered};
}
module.exports={reconcile};
