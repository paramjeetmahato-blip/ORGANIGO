"use strict";
const crypto=require("node:crypto");
const mongoose=require("mongoose");
const Return=require("../models/PurchaseReturn");
const Invoice=require("../models/PurchaseInvoice");
const Position=require("../models/InventoryCostPosition");
const {MAX_HEADER,MAX_PDF}=require("./generalJournal");
const {paise}=require("./procurement");
const {requestFingerprint}=require("./financeReference");
const fail=(message,clientStatus=400)=>{throw Object.assign(Error(message),{clientStatus});};
const isId=v=>typeof v==="string"&&/^[a-f0-9]{24}$/.test(v);
const id=v=>{if(!isId(v))fail("Invalid invoice or supplier identity.");return new mongoose.Types.ObjectId(v);};
const exact=(v,keys)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).sort().join(",")===keys;
const enabled=()=>require("./purchaseInvoice").enabled();
const scoped=session=>{if(!session?.inTransaction?.())fail("Protected return transaction required.",503);};
function parse(bytes){
 if(!Buffer.isBuffer(bytes))fail("Return body must contain metadata and PDF.");
 const end=bytes.indexOf(10);if(end<1||end>MAX_HEADER)fail("Invalid return header.");
 let m;try{m=JSON.parse(bytes.subarray(0,end).toString("utf8"));}catch{fail("Invalid return metadata.");}
 if(!exact(m,"companyId,confirmReturned,invoiceId,lines,noteNumber,total")||!isId(m.companyId)||!isId(m.invoiceId)||
 m.confirmReturned!==true||typeof m.noteNumber!=="string"||!/^[A-Za-z0-9][A-Za-z0-9 /._-]{2,79}$/.test(m.noteNumber.trim())||
 !Array.isArray(m.lines)||!m.lines.length||m.lines.length>50)fail("Confirm actual returned goods, original invoice and acknowledged debit note.");
 const lines=m.lines.map(l=>{
  if(!exact(l,"inventoryId,quantity")||!isId(l.inventoryId)||typeof l.quantity!=="string"||!/^[1-9][0-9]{0,8}$/.test(l.quantity))fail("Enter positive whole base-unit return quantities.");
  return {inventoryId:l.inventoryId,quantity:Number(l.quantity)};
 }).sort((a,b)=>a.inventoryId.localeCompare(b.inventoryId));
 if(new Set(lines.map(l=>l.inventoryId)).size!==lines.length)fail("Duplicate return item.");
 const totalPaise=paise(m.total),pdf=bytes.subarray(end+1);
 if(pdf.length>MAX_PDF||!/^%PDF-[12]\.\d/.test(pdf.subarray(0,8).toString("latin1"))||!pdf.subarray(-1024).toString("latin1").trimEnd().endsWith("%%EOF"))fail("A debit note / supplier acknowledgement PDF up to 5 MB is required.");
 const noteNumber=m.noteNumber.trim().replace(/ +/g," "),numberKey=noteNumber.toUpperCase();
 const data={companyId:m.companyId,invoiceId:m.invoiceId,numberKey,lines,totalPaise};
 return {...data,noteNumber,fingerprint:requestFingerprint(data,pdf),pdf};
}
function journalReference(companyId,supplierId,numberKey){
 return "PR-"+String(companyId)+"-"+String(supplierId)+"-"+crypto.createHash("sha256").update(numberKey).digest("hex").toUpperCase();
}
// Cumulative proportional cost in integer paise; a final return absorbs the residual.
function cumulative(line,quantity){
 if(!Number.isSafeInteger(line.quantity)||line.quantity<=0||!Number.isSafeInteger(line.amountPaise)||line.amountPaise<=0||
 !Number.isSafeInteger(quantity)||quantity<0||quantity>line.quantity)fail("Return quantity exceeds original invoiced quantity.",409);
 return Number(BigInt(line.amountPaise)*BigInt(quantity)/BigInt(line.quantity));
}
function amountFor(line,prior,quantity){
 const previous=prior?.quantity??0,oldAmount=prior?.amountPaise??0;
 if(!Number.isSafeInteger(quantity)||quantity<=0||oldAmount!==cumulative(line,previous))fail("Return history is not reconciled.",409);
 const next=previous+quantity;
 if(!Number.isSafeInteger(next))fail("Return quantity exceeds safe range.",409);
 const amount=cumulative(line,next)-oldAmount;
 if(amount<=0)fail("Return value rounds to zero paise. Combine quantities into a supported return.",409);
 return amount;
}
async function stateMap(companyId,invoices,session){
 scoped(session);
 const expected=new Map(invoices.map(r=>[String(r._id),r])),out=new Map();
 if(!expected.size)return out;
 const ids=invoices.map(r=>r._id);
 const rows=await Return.aggregate([{$match:{organizationId:companyId,invoiceId:{$in:ids}}},{$unwind:"$lines"},
 {$group:{_id:{invoiceId:"$invoiceId",supplierId:"$supplierId",branchId:"$branchId",inventoryId:"$lines.inventoryId",productId:"$lines.productId",unit:"$lines.unit"},quantity:{$sum:{$toDecimal:"$lines.quantity"}},amount:{$sum:{$toDecimal:"$lines.amountPaise"}}}}]).session(session).option({maxTimeMS:10000});
 for(const row of rows){
  const k=String(row._id.invoiceId),invoice=expected.get(k),item=String(row._id.inventoryId);
  const original=invoice?.lines.find(l=>String(l.inventoryId)===item);
  if(!invoice||!original||String(invoice.supplierId)!==String(row._id.supplierId)||String(invoice.branchId)!==String(row._id.branchId)||
    String(original.productId)!==String(row._id.productId)||original.unit!==row._id.unit)fail("Return identity history is inconsistent.",409);
  const q=Number(row.quantity.toString()),amount=Number(row.amount.toString());
  if(q<=0||amount<=0||amount!==cumulative(original,q))fail("Return history is inconsistent.",409);
  const current=out.get(k)||{total:0n,lines:new Map()};
  if(current.lines.has(item))fail("Duplicate return history identity.",409);
  current.lines.set(item,{quantity:q,amountPaise:amount});current.total+=BigInt(amount);out.set(k,current);
 }
 return out;
}
function view(row){return {id:String(row._id),invoiceId:String(row.invoiceId),invoiceNumber:row.invoiceNumber,noteNumber:row.noteNumber,supplierId:String(row.supplierId),
 totalPaise:row.totalPaise,journalId:String(row.journalId),voucherNumber:row.voucherNumber,postedAt:row.postedAt,
 lines:row.lines.map(l=>({inventoryId:String(l.inventoryId),unit:l.unit,quantity:l.quantity,amountPaise:l.amountPaise}))};}
function positionPlan(companyId,invoice,line,position,stock,quantity,amountPaise){
 if(!position||String(position.organizationId)!==String(companyId)||String(position.branchId)!==String(invoice.branchId)||
 String(position.productId)!==String(line.productId)||position.unit!==line.unit||stock.financeStockHold!==true||
 ![position.quantity,position.totalPaise,position.receiptCount,position.returnCount??0,stock.quantityOnHand,stock.financeCostRevision,quantity,amountPaise].every(n=>Number.isSafeInteger(n)&&n>=0)||
 position.receiptCount<1||position.quantity!==stock.quantityOnHand||stock.financeCostRevision!==position.receiptCount+(position.returnCount??0)||
 quantity<=0||amountPaise<=0||quantity>position.quantity||amountPaise>position.totalPaise)fail("Inventory cost or physical movement history is not reconciled.",409);
 const next={quantity:position.quantity-quantity,totalPaise:position.totalPaise-amountPaise,returnCount:(position.returnCount??0)+1};
 if((next.quantity===0)!==(next.totalPaise===0)||!Number.isSafeInteger(stock.financeCostRevision+1))fail("Remaining inventory quantity and cost are inconsistent.",409);
 return next;
}
async function items(db,companyId,query,session){
 scoped(session);if(!exact(query,"invoiceId"))fail("Invalid return item filters.");
 const invoice=await Invoice.findOne({_id:id(query.invoiceId),organizationId:companyId}).session(session).lean();
 if(!invoice)fail("Company invoice unavailable.",409);
 const paid=(await require("./supplierPayment").paidMap(companyId,[invoice],session)).get(String(invoice._id));
 const state=(await stateMap(companyId,[invoice],session)).get(String(invoice._id));
 const products=await db.collection("products").find({_id:{$in:invoice.lines.map(l=>l.productId)}},{session,projection:{name:1}}).toArray();
 const names=new Map(products.map(p=>[String(p._id),p.name]));
 return {invoiceId:String(invoice._id),invoiceNumber:invoice.invoiceNumber,postingEnabled:enabled(),...require("./supplierPayment").balance(invoice,paid,state?.total),
 rows:invoice.lines.map(l=>{const prior=state?.lines.get(String(l.inventoryId));return {inventoryId:String(l.inventoryId),name:names.get(String(l.productId))||String(l.productId),unit:l.unit,
 quantity:l.quantity,amountPaise:l.amountPaise,returnedQuantity:prior?.quantity??0,returnedPaise:prior?.amountPaise??0};})};
}
async function save(db,companyId,actor,input,session,posting,now){
 scoped(session);
 if(!enabled())fail("Purchase return posting is restricted to local testing.",409);
 if(input.companyId!==String(companyId))fail("Company changed. Refresh before posting.",409);
 const invoice=await Invoice.findOne({_id:id(input.invoiceId),organizationId:companyId}).session(session).lean();
 if(!invoice)fail("Company invoice unavailable.",409);
 const previous=await Return.findOne({organizationId:companyId,supplierId:invoice.supplierId,numberKey:input.numberKey}).select("+fingerprint").session(session).lean();
 if(previous){if(previous.fingerprint!==input.fingerprint)fail("Debit note already recorded with different details.",409);return {purchaseReturn:view(previous),reused:true};}
 await posting.checkPeriod(now);
 const opt={session,maxTimeMS:10000};
 if(!await db.collection("branches").findOne({_id:invoice.branchId,organizationId:companyId,branchType:"OWN",isActive:true},opt))fail("Own branch unavailable.",409);
 const paid=(await require("./supplierPayment").paidMap(companyId,[invoice],session)).get(String(invoice._id));
 const state=(await stateMap(companyId,[invoice],session)).get(String(invoice._id));
 const due=require("./supplierPayment").balance(invoice,paid,state?.total).duePaise;
 const original=new Map(invoice.lines.map(l=>[String(l.inventoryId),l]));
 const planned=input.lines.map(l=>{
  const row=original.get(l.inventoryId);if(!row)fail("Return item not on original invoice.",409);
  return {line:row,quantity:l.quantity,amountPaise:amountFor(row,state?.lines.get(l.inventoryId),l.quantity)};
 });
 if(planned.reduce((n,l)=>n+BigInt(l.amountPaise),0n)!==BigInt(input.totalPaise)||input.totalPaise>due)fail("Debit note must equal original allocated cost and cannot exceed unpaid invoice balance. Refund/credit workflow not enabled.",409);
 const returnId=new mongoose.Types.ObjectId(),lines=[];
 for(const p of planned){
  const l=p.line,scope={organizationId:companyId,branchId:invoice.branchId,productId:l.productId,variantId:null};
  const filter={_id:l.inventoryId,...scope,stockUnit:l.unit,isActive:true,financeStockHold:true};
  const stock=await db.collection("inventories").findOne(filter,opt);
  const position=await Position.findById(l.inventoryId).session(session).lean();
  if(!stock)fail("Held inventory unavailable.",409);
  const next=positionPlan(companyId,invoice,l,position,stock,p.quantity,p.amountPaise);
  const moves=db.collection("stockmovements");
  const orderCount=stock.financeOrderRevision??0;
  if(!Number.isSafeInteger(orderCount)||orderCount<0||(orderCount>0&&!require("./orderCostReservations").enabled())||await moves.countDocuments({...scope,movementType:{$in:["ORDER","ORDER_CANCELLATION"]},referenceType:"ORDER"},opt)!==orderCount||await moves.countDocuments(scope,opt)!==stock.financeCostRevision+orderCount||
     await moves.countDocuments({...scope,movementType:"PURCHASE",referenceType:"PURCHASE"},opt)!==position.receiptCount||
     await moves.countDocuments({...scope,movementType:"PURCHASE_RETURN",referenceType:"RETURN"},opt)!==(position.returnCount??0))fail("Stock movements are not reconciled.",409);
  const updated=await db.collection("inventories").updateOne({...filter,quantityOnHand:position.quantity,financeCostRevision:stock.financeCostRevision},
    {$set:{quantityOnHand:next.quantity},$inc:{financeCostRevision:1}},opt);
  if(updated.matchedCount!==1)fail("Stock changed. Reconcile before returning.",409);
  const cost=await Position.updateOne({_id:l.inventoryId,organizationId:companyId,quantity:position.quantity,totalPaise:position.totalPaise,receiptCount:position.receiptCount,
   ...(position.returnCount===undefined?{returnCount:{$exists:false}}:{returnCount:position.returnCount})},{$set:next},{session,runValidators:true});
  if(cost.matchedCount!==1)fail("Stock cost changed.",409);
  await require("../../inventory/services/stockMovements").recordPurchaseReturn(stock,position.quantity,next.quantity,returnId,actor,session);
  lines.push({inventoryId:l.inventoryId,productId:l.productId,unit:l.unit,quantity:p.quantity,amountPaise:p.amountPaise,previousQuantity:position.quantity,newQuantity:next.quantity,previousCostPaise:position.totalPaise,newCostPaise:next.totalPaise});
 }
 const journal=await posting.commitPurchaseReturn(invoice,input,now);
 const [row]=await Return.create([{_id:returnId,organizationId:companyId,supplierId:invoice.supplierId,branchId:invoice.branchId,invoiceId:invoice._id,invoiceNumber:invoice.invoiceNumber,
 noteNumber:input.noteNumber,numberKey:input.numberKey,fingerprint:input.fingerprint,totalPaise:input.totalPaise,postedAt:now,postedBy:actor,journalId:journal.id,voucherNumber:journal.voucherNumber,lines}],{session});
 return {purchaseReturn:view(row),reused:false};
}
module.exports={enabled,parse,cumulative,amountFor,stateMap,positionPlan,view,items,save,journalReference};
