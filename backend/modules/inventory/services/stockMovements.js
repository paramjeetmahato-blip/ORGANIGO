"use strict";
// Physical inventory history only; this service never posts financial journals.
const mongoose=require("mongoose");
const StockMovement=require("../models/StockMovement");
const units=new Set(["GRAM","MILLILITRE","PIECE"]);
const isId=value=>mongoose.isObjectIdOrHexString(value);
const validQuantity=value=>Number.isSafeInteger(value)&&value>=0;
function requireTransaction(session){
 if(!session?.inTransaction?.())throw Error("Stock movement requires an active database transaction.");
}
function movementData(inventory,before,after,options){
 if(!inventory||!isId(inventory._id)||!isId(inventory.organizationId)||!isId(inventory.branchId)||!isId(inventory.productId)||
    (inventory.variantId!=null&&!isId(inventory.variantId))||!units.has(inventory.stockUnit))throw Error("Invalid inventory identity.");
 if(!validQuantity(before)||!validQuantity(after))throw Error("Invalid stock quantity.");
 if(!["adjustment","order","receipt"].includes(options?.kind))throw Error("Invalid stock movement type.");
 if(options.kind==="order"&&(!isId(options.referenceId)||before===after))throw Error("Invalid order stock reference.");
 if(options.kind!=="order"&&!isId(options.actor))throw Error("Missing stock movement actor.");
 if(options.kind==="receipt"&&(!isId(options.referenceId)||after<=before))throw Error("Invalid goods receipt movement.");
 if(before===after)return null;
 const increase=after>before, order=options.kind==="order", receipt=options.kind==="receipt";
 return {organizationId:inventory.organizationId,branchId:inventory.branchId,productId:inventory.productId,variantId:inventory.variantId??null,
  movementType:receipt?"PURCHASE":order?(increase?"ORDER_CANCELLATION":"ORDER"):(increase?"ADJUSTMENT_IN":"ADJUSTMENT_OUT"),
  quantity:Math.abs(after-before),previousStock:before,newStock:after,stockUnit:inventory.stockUnit,
  referenceType:receipt?"PURCHASE":order?"ORDER":"MANUAL",referenceId:order||receipt?options.referenceId:inventory._id,
  performedBy:order?null:options.actor,reason:receipt?"Full goods receipt":order?(increase?"Order stock release":"Order stock reservation"):"Manual listing stock adjustment"};
}
async function recordMovement(inventory,before,after,options,session){
 requireTransaction(session);
 const data=movementData(inventory,before,after,options);
 if(!data)return null;
 // Until automated COGS and stock returns are implemented, do not let a
 // financially posted testing item change quantity outside later GRNs.
 if(options.kind!=="receipt"){
  const row=await mongoose.connection.db.collection("inventories").findOne({_id:inventory._id,organizationId:inventory.organizationId},{session,projection:{financeStockHold:1}});
  if(row?.financeStockHold===true)throw Object.assign(Error("Costed stock is held until outbound accounting is enabled."),{clientStatus:409,statusCode:409});
 }
 const [record]=await StockMovement.create([data],{session});
 return record;
}
async function recordPurchaseReturn(inventory,before,after,referenceId,actor,session){
 requireTransaction(session);
 if(!require("../../accounting/services/purchaseReturn").enabled()||!isId(referenceId)||!isId(actor)||!validQuantity(before)||!validQuantity(after)||after>=before)
  throw Object.assign(Error("Invalid protected purchase return movement."),{clientStatus:409});
 const row=await mongoose.connection.db.collection("inventories").findOne({_id:inventory._id,organizationId:inventory.organizationId,branchId:inventory.branchId,productId:inventory.productId,
  variantId:null,financeStockHold:true,quantityOnHand:after,stockUnit:inventory.stockUnit,financeCostRevision:inventory.financeCostRevision+1},{session});
 if(!row)throw Object.assign(Error("Protected return stock identity changed."),{clientStatus:409});
 const base=movementData(inventory,before,after,{kind:"adjustment",actor});
 const [record]=await StockMovement.create([{...base,movementType:"PURCHASE_RETURN",referenceType:"RETURN",referenceId,reason:"Controlled purchase return"}],{session});
 return record;
}
module.exports={movementData,recordMovement,recordPurchaseReturn,requireTransaction};
