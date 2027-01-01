"use strict";
const crypto=require("node:crypto");
const mongoose=require("mongoose");
const Purchase=require("../../../models/Purchase");
const Supplier=require("../../../models/Supplier");
const GoodsReceipt=require("../models/GoodsReceipt");
const Inventory=require("../../inventory/models/Inventory");
const {inventoryPipeline}=require("./procurement");
const {recordMovement,requireTransaction}=require("../../inventory/services/stockMovements");
const fail=(message,clientStatus=400)=>{throw Object.assign(Error(message),{clientStatus});};
const isId=value=>typeof value==="string"&&/^[a-f0-9]{24}$/.test(value);
const oid=value=>new mongoose.Types.ObjectId(value);
function receiptInput(input,companyId){
 if(!input||typeof input!=="object"||Array.isArray(input)||Object.keys(input).sort().join(",")!=="companyId,confirm,draftId"||
 !isId(input.companyId)||!isId(input.draftId)||input.confirm!==true)fail("Confirm the full delivery of a saved purchase draft.");
 if(input.companyId!==String(companyId))fail("Company changed. Refresh before receiving.",409);
 return input.draftId;
}
function validateDraft(draft){
 const lines=draft.items.map(item=>({inventoryId:String(item.inventoryId),quantity:item.baseQuantity,amountPaise:item.draftAmountPaise}));
 const meta={supplierId:String(draft.supplierId),branchId:String(draft.branchId),lines,notes:draft.notes,totalPaise:draft.draftTotalPaise};
 const hash=crypto.createHash("sha256").update(JSON.stringify(meta)).digest("hex");
 if(hash!==draft.draftFingerprint||draft.status!=="DRAFT"||draft.paymentStatus!=="UNPAID"||draft.paymentMethod!=="CREDIT"||
 draft.invoiceNumber||!Number.isSafeInteger(draft.draftTotalPaise)||draft.draftTotalPaise>100000000000)fail("Purchase draft is not eligible; review its original quantities and values.",409);
}
function receiptView(row){
 return {id:String(row._id),number:row.number,receivedAt:row.receivedAt,estimatedTotalPaise:row.estimatedTotalPaise,
  financialStatus:"INVOICE_NOT_POSTED"};
}
async function saveReceipt(db,companyId,actor,input,session,audit,assertOpen,now=new Date()){
 requireTransaction(session);
 const draftId=oid(receiptInput(input,companyId));
 // A replay of this exact draft returns the same receipt, without adding any stock.
 const prior=await GoodsReceipt.findOne({_id:draftId,organizationId:companyId}).session(session).lean();
 if(prior){
  const invoice=await require("../models/PurchaseInvoice").findOne({_id:draftId,organizationId:companyId}).session(session).lean();
  return {receipt:{...receiptView(prior),...(invoice?{financialStatus:"INVOICE_POSTED"}:{})},reused:true};
 }
 await assertOpen(now);
 const draft=await Purchase.findOne({_id:draftId,organizationId:companyId,draftTotalPaise:{$type:"number"}})
 .select("+draftFingerprint").session(session);
 if(!draft)fail("Purchase draft unavailable in this company.",409);
 try{await draft.validate();}catch(e){fail("Purchase draft validation failed; nothing received.",409);}
 validateDraft(draft);
 const opt={session,projection:{_id:1},maxTimeMS:10000};
 const store=await db.collection("branches").findOne({_id:draft.branchId,organizationId:companyId,branchType:"OWN",isActive:true},opt);
 const supplier=await Supplier.exists({_id:draft.supplierId,organizationId:companyId,isActive:true}).session(session);
 if(!store||!supplier)fail("Supplier or own branch unavailable; nothing received.",409);
 const inventory=await db.collection("inventories").aggregate(inventoryPipeline(companyId,draft.branchId,null,draft.items.map(item=>item.inventoryId)),{session,maxTimeMS:10000}).toArray();
 const byId=new Map(inventory.map(row=>[String(row._id),row]));
 if(byId.size!==draft.items.length)fail("A listing is no longer eligible; nothing received.",409);
 const lines=[];
 for(const item of draft.items){
  const row=byId.get(String(item.inventoryId));
  if(!row||String(row.productId)!==String(item.productId)||row.stockUnit!==item.baseUnit)fail("Stock identity or unit changed; nothing received.",409);
  const quantity=item.baseQuantity;
  const before=await Inventory.findOneAndUpdate({_id:item.inventoryId,organizationId:companyId,branchId:draft.branchId,
    productId:item.productId,variantId:null,isActive:true,stockUnit:item.baseUnit,
    quantityOnHand:{$gte:0,$lte:Number.MAX_SAFE_INTEGER-quantity}},
    {$inc:{quantityOnHand:quantity}},{session,returnDocument:"before",lean:true});
  if(!before||!Number.isSafeInteger(before.quantityOnHand))fail("Stock quantity unavailable or invalid; nothing received.",409);
  const after=before.quantityOnHand+quantity;
  await recordMovement(before,before.quantityOnHand,after,{kind:"receipt",referenceId:draftId,actor},session);
  lines.push({inventoryId:item.inventoryId,productId:item.productId,name:item.productName,unit:item.baseUnit,
    quantity,previousStock:before.quantityOnHand,newStock:after,estimatedPaise:item.draftAmountPaise});
 }
 const [receipt]=await GoodsReceipt.create([{_id:draftId,organizationId:companyId,branchId:draft.branchId,supplierId:draft.supplierId,
   number:"GRN-"+String(draftId).toUpperCase(),purchaseNumber:draft.purchaseNumber,receivedAt:now,receivedBy:actor,
   estimatedTotalPaise:draft.draftTotalPaise,lines}],{session});
 await audit(draftId,"COMPANY_GOODS_RECEIVED");
 return {receipt:receiptView(receipt),reused:false};
}
module.exports={receiptInput,validateDraft,receiptView,saveReceipt};
