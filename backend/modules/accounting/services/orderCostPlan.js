"use strict";
// Domain calculations only. Amounts are integer paise and quantities are base units.
const {allocate,restore,groupOrderQuantities}=require("./inventoryValuation");
const whole=n=>Number.isSafeInteger(n)&&n>=0;
const id=v=>/^[a-f0-9]{24}$/.test(String(v));
const equal=(a,b)=>String(a)===String(b);
const fail=message=>{throw Object.assign(Error(message),{status:409,clientStatus:409});};
function identity(order){
 if(!id(order?._id)||!id(order?.store?.organizationId)||!id(order?.store?.branchId)||
    !["COD","Cash on Delivery"].includes(order.paymentMethod))fail("Only scoped COD order costing is enabled.");
 return {orderId:String(order._id),organizationId:String(order.store.organizationId),branchId:String(order.store.branchId),
  items:groupOrderQuantities(order.items)};
}
function validatePosition(scope,item,stock,position){
 if(!stock||!position||!id(stock._id)||!equal(position._id,stock._id)||stock.variantId!=null||
    ![stock,position].every(row=>equal(row.organizationId,scope.organizationId)&&equal(row.branchId,scope.branchId)&&equal(row.productId,item.productId))||
    stock.stockUnit!==item.unit||position.unit!==item.unit||stock.financeStockHold!==true||
    ![stock.quantityOnHand,stock.financeCostRevision,stock.financeOrderRevision??0,position.quantity,position.totalPaise,position.receiptCount,position.returnCount??0].every(whole)||
    position.receiptCount<1||stock.financeCostRevision!==position.receiptCount+(position.returnCount??0)||
    stock.quantityOnHand!==position.quantity||(!position.quantity&&position.totalPaise)||
    !Number.isSafeInteger(stock.financeOrderRevision??0)||(stock.financeOrderRevision??0)>=Number.MAX_SAFE_INTEGER)
  fail("Inventory cost identity or balance is not reconciled.");
}
function reserveLine(scope,item,stock,position){
 validatePosition(scope,item,stock,position);
 if(stock.isActive!==true)fail("Inventory is inactive.");
 const {allocation,remaining}=allocate(position.quantity,position.totalPaise,item.quantity);
 return {line:{inventoryId:String(stock._id),productId:item.productId,unit:item.unit,...allocation},next:remaining};
}
function releaseLine(scope,item,stock,position,line){
 validatePosition(scope,item,stock,position);
 if(!line||!equal(line.inventoryId,stock._id)||!equal(line.productId,item.productId)||line.unit!==item.unit||
    line.quantity!==item.quantity||!whole(line.amountPaise))fail("Reservation does not match original stock identity.");
 return restore(position.quantity,position.totalPaise,{quantity:line.quantity,amountPaise:line.amountPaise});
}
function total(lines){
 if(!Array.isArray(lines)||!lines.length||lines.some(x=>!whole(x.amountPaise)))fail("Invalid reservation cost.");
 const sum=lines.reduce((n,l)=>n+BigInt(l.amountPaise),0n);
 if(sum>BigInt(Number.MAX_SAFE_INTEGER))fail("Order carrying cost exceeds safe integer range.");
 return Number(sum);
}
module.exports={identity,validatePosition,reserveLine,releaseLine,total};
