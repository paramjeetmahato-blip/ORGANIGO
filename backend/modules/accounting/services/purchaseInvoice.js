"use strict";
const crypto=require("node:crypto");
const mongoose=require("mongoose");
const Invoice=require("../models/PurchaseInvoice");
const Receipt=require("../models/GoodsReceipt");
const Position=require("../models/InventoryCostPosition");
const period=require("./financePeriod");
const {MAX_HEADER,MAX_PDF}=require("./generalJournal");
const {paise}=require("./procurement");
const fail=(message,clientStatus=400)=>{throw Object.assign(Error(message),{clientStatus});};
const isId=v=>typeof v==="string"&&/^[a-f0-9]{24}$/.test(v);
const exact=(v,keys)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).sort().join(",")===keys;
function enabled(){
 const c=mongoose.connection;
 return process.env.ACCOUNTING_PURCHASE_TEST_MODE==="1"&&c.host==="127.0.0.1"&&
 (c.name==="organigo_testing"||(/^company_finance_[a-f0-9]{24}$/.test(c.name)&&!!process.env.COMMERCE_TEST_URI)||require("./orderCostReservations").enabled());
}
function parse(bytes,now=new Date()){
 if(!Buffer.isBuffer(bytes))fail("Invoice body must contain metadata and PDF.");
 const end=bytes.indexOf(10);
 if(end<1||end>MAX_HEADER)fail("Invalid invoice header.");
 let m;try{m=JSON.parse(bytes.subarray(0,end).toString("utf8"));}catch{fail("Invalid invoice metadata.");}
 if(!exact(m,"companyId,confirmNoSeparateCharges,invoiceDate,invoiceNumber,lines,receiptId,total")||
 !isId(m.companyId)||!isId(m.receiptId)||m.confirmNoSeparateCharges!==true||
 typeof m.invoiceNumber!=="string"||!/^[A-Za-z0-9][A-Za-z0-9 /._-]{0,79}$/.test(m.invoiceNumber.trim())||
 typeof m.invoiceDate!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(m.invoiceDate)||
 !Array.isArray(m.lines)||!m.lines.length||m.lines.length>50)fail("Confirm exact invoice details without separately charged tax or other charges.");
 if(!period.validDay(m.invoiceDate)||m.invoiceDate>period.istDay(now))fail("Invalid or future supplier invoice date.");
 const lines=m.lines.map(l=>{
  if(!exact(l,"amount,inventoryId")||!isId(l.inventoryId))fail("Invalid invoice line.");
  return {inventoryId:l.inventoryId,amountPaise:paise(l.amount)};
 }).sort((a,b)=>a.inventoryId.localeCompare(b.inventoryId));
 const totalPaise=paise(m.total);
 if(new Set(lines.map(l=>l.inventoryId)).size!==lines.length||lines.reduce((sum,l)=>sum+BigInt(l.amountPaise),0n)!==BigInt(totalPaise))fail("Invoice line amounts must match the exact total.");
 const pdf=bytes.subarray(end+1);
 if(pdf.length>MAX_PDF||!/^%PDF-[12]\.\d/.test(pdf.subarray(0,8).toString("latin1"))||!pdf.subarray(-1024).toString("latin1").trimEnd().endsWith("%%EOF"))fail("A PDF invoice up to 5 MB is required.");
 const data={companyId:m.companyId,receiptId:m.receiptId,invoiceDate:m.invoiceDate,invoiceNumber:m.invoiceNumber.trim(),lines,totalPaise};
 return {...data,numberKey:data.invoiceNumber.replace(/\s+/g," ").toUpperCase(),fingerprint:crypto.createHash("sha256").update(JSON.stringify(data)).update(pdf).digest("hex"),pdf};
}
function view(row,paid=0n,returned=0n){return {id:String(row._id),invoiceNumber:row.invoiceNumber,invoiceDate:row.invoiceDate,totalPaise:row.totalPaise,journalId:String(row.journalId),voucherNumber:row.voucherNumber,financialStatus:"INVOICE_POSTED",...require("./supplierPayment").balance(row,paid,returned)};}
function planCost(companyId,branchId,l,stock,position,amountPaise){
 if(position&&(String(position.organizationId)!==String(companyId)||String(position.branchId)!==String(branchId)||String(position.productId)!==String(l.productId)||position.unit!==l.unit))fail("Inventory cost identity mismatch.",409);
 const previousQuantity=position?.quantity??0,previousCostPaise=position?.totalPaise??0,receiptCount=position?.receiptCount??0,returnCount=position?.returnCount??0;
 if(![previousQuantity,previousCostPaise,receiptCount,returnCount,l.previousStock,l.newStock,l.quantity,stock.quantityOnHand].every(n=>Number.isSafeInteger(n)&&n>=0)||
  l.quantity<=0||l.newStock-l.previousStock!==l.quantity||stock.quantityOnHand!==l.newStock||previousQuantity!==l.previousStock||
  (!position&&(stock.financeStockHold===true||stock.financeCostRevision!==undefined))||
  (position&&(stock.financeStockHold!==true||receiptCount<1||(previousCostPaise===0)!==(previousQuantity===0)||stock.financeCostRevision!==receiptCount+returnCount)))fail("Previous stock lacks a verified cost balance.",409);
 const newCostPaise=previousCostPaise+amountPaise;
 if(!Number.isSafeInteger(amountPaise)||amountPaise<=0||!Number.isSafeInteger(newCostPaise)||!Number.isSafeInteger(receiptCount+returnCount+1))fail("Inventory cost exceeds safe limit.",409);
 return {previousQuantity,previousCostPaise,receiptCount,newCostPaise};
}
async function save(db,companyId,actor,input,session,posting,now=new Date()){
 if(!enabled())fail("Purchase invoice posting is restricted to local testing.",409);
 if(input.companyId!==String(companyId))fail("Company changed. Refresh before posting.",409);
 const receiptId=new mongoose.Types.ObjectId(input.receiptId);
 const existing=await Invoice.findOne({_id:receiptId,organizationId:companyId}).select("+fingerprint").session(session).lean();
 if(existing){if(existing.fingerprint!==input.fingerprint)fail("Receipt already invoiced with different details.",409);const paid=await require("./supplierPayment").paidMap(companyId,[existing],session);const returned=await require("./purchaseReturn").stateMap(companyId,[existing],session);return {invoice:view(existing,paid.get(String(existing._id)),returned.get(String(existing._id))?.total),reused:true};}
 await posting.checkPeriod(now);
 const receipt=await Receipt.findOne({_id:receiptId,organizationId:companyId}).session(session).lean();
 if(!receipt)fail("Company goods receipt not found.",409);
 const opt={session,maxTimeMS:10000};
 const branch=await db.collection("branches").findOne({_id:receipt.branchId,organizationId:companyId,branchType:"OWN",isActive:true},opt);
 const supplier=await db.collection("suppliers").findOne({_id:receipt.supplierId,organizationId:companyId,isActive:true},opt);
 if(!branch||!supplier)fail("Supplier or company branch unavailable.",409);
 if(await Invoice.exists({organizationId:companyId,supplierId:receipt.supplierId,numberKey:input.numberKey}).session(session))fail("Supplier invoice number already recorded.",409);
 const amounts=new Map(input.lines.map(l=>[l.inventoryId,l.amountPaise]));
 if(amounts.size!==receipt.lines.length||receipt.lines.some(l=>!amounts.has(String(l.inventoryId))))fail("Invoice must match every item of the full goods receipt.",409);
 const lines=[];
 for(const l of receipt.lines){
  const filter={_id:l.inventoryId,organizationId:companyId,branchId:receipt.branchId,productId:l.productId,variantId:null,stockUnit:l.unit,isActive:true,quantityOnHand:l.newStock};
  const stock=await db.collection("inventories").findOne(filter,opt);
  if(!stock)fail("Physical stock changed after receipt. Reconcile before posting.",409);
  const position=await Position.findById(l.inventoryId).session(session).lean();
  const amountPaise=amounts.get(String(l.inventoryId));
  const {previousQuantity,previousCostPaise,receiptCount,newCostPaise}=planCost(companyId,receipt.branchId,l,stock,position,amountPaise);
  const scope={organizationId:companyId,branchId:receipt.branchId,productId:l.productId,variantId:null};
  const moves=db.collection("stockmovements");
  const count=await moves.countDocuments(scope,opt);
  const match=await moves.countDocuments({...scope,movementType:"PURCHASE",referenceType:"PURCHASE",referenceId:receiptId,quantity:l.quantity,previousStock:l.previousStock,newStock:l.newStock,stockUnit:l.unit},opt);
  const returnCount=position?.returnCount??0;
  const orderCount=stock.financeOrderRevision??0;
  if(!Number.isSafeInteger(orderCount)||orderCount<0||(orderCount>0&&!require("./orderCostReservations").enabled())||(!position&&orderCount!==0)||await moves.countDocuments({...scope,movementType:{$in:["ORDER","ORDER_CANCELLATION"]},referenceType:"ORDER"},opt)!==orderCount||count!==receiptCount+returnCount+orderCount+1||match!==1||await moves.countDocuments({...scope,movementType:"PURCHASE",referenceType:"PURCHASE"},opt)!==receiptCount+1||await moves.countDocuments({...scope,movementType:"PURCHASE_RETURN",referenceType:"RETURN"},opt)!==returnCount)fail("Stock movement history is not fully reconciled.",409);
  // Update the physical row under the same transaction: any concurrent stock writer must conflict.
  const update=await db.collection("inventories").updateOne(filter,{$set:{financeStockHold:true},$inc:{financeCostRevision:1}},opt);
  if(update.matchedCount!==1)fail("Stock changed; retry after reconciliation.",409);
  const next={quantity:l.newStock,totalPaise:newCostPaise,receiptCount:receiptCount+1};
  if(position){
   const result=await Position.updateOne({_id:l.inventoryId,organizationId:companyId,receiptCount},{$set:next},{session,runValidators:true});
   if(result.matchedCount!==1)fail("Inventory cost changed; nothing posted.",409);
  }else await Position.create([{_id:l.inventoryId,organizationId:companyId,branchId:receipt.branchId,productId:l.productId,unit:l.unit,...next,returnCount:0}],{session});
  lines.push({inventoryId:l.inventoryId,productId:l.productId,unit:l.unit,quantity:l.quantity,amountPaise,previousQuantity,newQuantity:l.newStock,previousCostPaise,newCostPaise});
 }
 const journal=await posting.commitPurchase(receipt,input,now);
 const [invoice]=await Invoice.create([{_id:receiptId,organizationId:companyId,branchId:receipt.branchId,supplierId:receipt.supplierId,
  invoiceNumber:input.invoiceNumber,numberKey:input.numberKey,invoiceDate:input.invoiceDate,postedAt:now,postedBy:actor,totalPaise:input.totalPaise,
  fingerprint:input.fingerprint,journalId:journal.id,voucherNumber:journal.voucherNumber,lines}],{session});
 return {invoice:view(invoice),reused:false};
}
module.exports={enabled,parse,view,planCost,save};
