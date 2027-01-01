"use strict";
const crypto=require("node:crypto");
const mongoose=require("mongoose");
const Payment=require("../models/SupplierPayment");
const Invoice=require("../models/PurchaseInvoice");
const {MAX_HEADER,MAX_PDF}=require("./generalJournal");
const {paise}=require("./procurement");
const {requestFingerprint}=require("./financeReference");
const fail=(message,clientStatus=400)=>{throw Object.assign(Error(message),{clientStatus});};
const isId=v=>typeof v==="string"&&/^[a-f0-9]{24}$/.test(v);
const id=v=>{if(!isId(v))fail("Invalid supplier or invoice identity.");return new mongoose.Types.ObjectId(v);};
const exact=(v,keys)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).sort().join(",")===keys;
const enabled=()=>require("./purchaseInvoice").enabled();
function parse(bytes){
 if(!Buffer.isBuffer(bytes))fail("Payment body must contain metadata and PDF.");
 const end=bytes.indexOf(10);
 if(end<1||end>MAX_HEADER)fail("Invalid payment header.");
 let m;try{m=JSON.parse(bytes.subarray(0,end).toString("utf8"));}catch{fail("Invalid payment metadata.");}
 if(!exact(m,"allocations,companyId,confirmPaid,fund,reference,supplierId,total")||!isId(m.companyId)||!isId(m.supplierId)||
 m.confirmPaid!==true||!["1000","1010"].includes(m.fund)||typeof m.reference!=="string"||
 !/^[A-Za-z0-9][A-Za-z0-9 /._-]{2,79}$/.test(m.reference.trim())||
 !Array.isArray(m.allocations)||!m.allocations.length||m.allocations.length>50)fail("Confirm the completed payment, exact reference and 1–50 invoice allocations.");
 const allocations=m.allocations.map(l=>{
  if(!exact(l,"amount,invoiceId")||!isId(l.invoiceId))fail("Invalid payment allocation.");
  return {invoiceId:l.invoiceId,amountPaise:paise(l.amount)};
 }).sort((a,b)=>a.invoiceId.localeCompare(b.invoiceId));
 const totalPaise=paise(m.total);
 if(new Set(allocations.map(l=>l.invoiceId)).size!==allocations.length||allocations.reduce((n,l)=>n+BigInt(l.amountPaise),0n)!==BigInt(totalPaise))fail("Allocations must match the exact payment total.");
 const pdf=bytes.subarray(end+1);
 if(pdf.length>MAX_PDF||!/^%PDF-[12]\.\d/.test(pdf.subarray(0,8).toString("latin1"))||!pdf.subarray(-1024).toString("latin1").trimEnd().endsWith("%%EOF"))fail("A payment proof PDF up to 5 MB is required.");
 const reference=m.reference.trim().replace(/ +/g," "),referenceKey=reference.toUpperCase();
 const data={companyId:m.companyId,supplierId:m.supplierId,fund:m.fund,referenceKey,allocations,totalPaise};
 return {...data,reference,fingerprint:requestFingerprint(data,pdf),pdf};
}
function journalReference(companyId,referenceKey){
 return "SP-"+String(companyId)+"-"+crypto.createHash("sha256").update(referenceKey).digest("hex").toUpperCase();
}
function balance(invoice,paid=0n,returned=0n){
 if(!Number.isSafeInteger(invoice.totalPaise)||invoice.totalPaise<=0||typeof paid!=="bigint"||paid<0n||typeof returned!=="bigint"||returned<0n||paid+returned>BigInt(invoice.totalPaise))fail("Supplier invoice balance is inconsistent. Reconcile before paying.",409);
 const due=BigInt(invoice.totalPaise)-paid-returned;
 return {paidPaise:Number(paid),returnedPaise:Number(returned),duePaise:Number(due),paymentStatus:due===0n?(returned===0n?"PAID":paid===0n?"RETURNED":"SETTLED"):paid===0n&&returned===0n?"UNPAID":"PARTIAL"};
}
function planAllocations(invoices,paid,input,returns=new Map()){
 const byId=new Map(invoices.map(r=>[String(r._id),r]));
 return input.allocations.map(a=>{
  const invoice=byId.get(a.invoiceId);
  if(!invoice||String(invoice.organizationId)!==input.companyId||String(invoice.supplierId)!==input.supplierId)fail("Invoice does not belong to this supplier and company.",409);
  if(!Number.isSafeInteger(a.amountPaise)||a.amountPaise<=0||a.amountPaise>balance(invoice,paid.get(a.invoiceId),returns.get(a.invoiceId)?.total).duePaise)fail("Allocation exceeds the outstanding invoice balance.",409);
  return {invoiceId:invoice._id,branchId:invoice.branchId,invoiceNumber:invoice.invoiceNumber,amountPaise:a.amountPaise};
 });
}
async function paidMap(companyId,invoices,session){
 if(!session?.inTransaction?.())fail("Protected supplier statement transaction required.",503);
 const expected=new Map(invoices.map(r=>[String(r._id),r]));
 if(!expected.size)return new Map();
 const ids=invoices.map(r=>r._id);
 const rows=await Payment.aggregate([{$match:{organizationId:companyId,"allocations.invoiceId":{$in:ids}}},{$unwind:"$allocations"},
 {$match:{"allocations.invoiceId":{$in:ids}}},{$group:{_id:{invoiceId:"$allocations.invoiceId",supplierId:"$supplierId",branchId:"$allocations.branchId"},paid:{$sum:{$toDecimal:"$allocations.amountPaise"}}}}]).session(session).option({maxTimeMS:10000});
 const result=new Map();
 for(const row of rows){
  const k=String(row._id.invoiceId),invoice=expected.get(k);
  if(!invoice||String(invoice.supplierId)!==String(row._id.supplierId)||String(invoice.branchId)!==String(row._id.branchId)||result.has(k))fail("Supplier payment allocation identity is inconsistent.",409);
  const amount=BigInt(row.paid.toString());balance(invoice,amount);result.set(k,amount);
 }
 return result;
}
function view(row){return {id:String(row._id),supplierId:String(row.supplierId),reference:row.reference,fund:row.fund,totalPaise:row.totalPaise,voucherNumber:row.voucherNumber,journalId:String(row.journalId),postedAt:row.postedAt,
 allocations:row.allocations.map(a=>({invoiceId:String(a.invoiceId),branchId:String(a.branchId),invoiceNumber:a.invoiceNumber,amountPaise:a.amountPaise}))};}
async function save(db,companyId,actor,input,session,posting,now){
 if(!session?.inTransaction?.())fail("Protected supplier posting transaction required.",503);
 if(!enabled())fail("Supplier payment posting is restricted to local testing.",409);
 if(input.companyId!==String(companyId))fail("Company changed. Refresh before posting.",409);
 const existing=await Payment.findOne({organizationId:companyId,referenceKey:input.referenceKey}).select("+fingerprint").session(session).lean();
 if(existing){if(existing.fingerprint!==input.fingerprint)fail("Payment reference already recorded with different details.",409);return {payment:view(existing),reused:true};}
 await posting.checkPeriod(now);
 const supplier=await db.collection("suppliers").findOne({_id:id(input.supplierId),organizationId:companyId},{session,projection:{_id:1}});
 if(!supplier)fail("Supplier unavailable in this company.",409);
 const invoices=await Invoice.find({organizationId:companyId,supplierId:supplier._id,_id:{$in:input.allocations.map(a=>id(a.invoiceId))}}).session(session).lean();
 if(invoices.length!==input.allocations.length)fail("Invoice does not belong to this supplier and company.",409);
 const allocations=planAllocations(invoices,await paidMap(companyId,invoices,session),input,await require("./purchaseReturn").stateMap(companyId,invoices,session));
 const journal=await posting.commitSupplierPayment(input,now);
 const [payment]=await Payment.create([{organizationId:companyId,supplierId:supplier._id,journalId:journal.id,postedBy:actor,reference:input.reference,
 referenceKey:input.referenceKey,fingerprint:input.fingerprint,fund:input.fund,totalPaise:input.totalPaise,postedAt:now,voucherNumber:journal.voucherNumber,allocations}],{session});
 return {payment:view(payment),reused:false};
}
async function list(db,companyId,kind,query,session){
 if(!session?.inTransaction?.())fail("Protected supplier statement transaction required.",503);
 if(!["payables","payments","returns"].includes(kind)||Object.keys(query).some(k=>!["supplierId","after"].includes(k)))fail("Invalid supplier statement filters.");
 const supplierId=id(query.supplierId),cursor=query.after===undefined?null:id(query.after);
 const supplier=await db.collection("suppliers").findOne({_id:supplierId,organizationId:companyId},{session,projection:{supplierName:1}});
 if(!supplier)fail("Supplier unavailable in this company.",409);
 const scope={organizationId:companyId,supplierId},filter={...scope,...(cursor?{_id:{$gt:cursor}}:{})};
 const Return=require("../models/PurchaseReturn");
 const model=kind==="payables"?Invoice:kind==="payments"?Payment:Return;
 const rows=await model.find(filter).sort({_id:1}).limit(51).session(session).maxTimeMS(10000).lean();
 const page=rows.slice(0,50);
 const paid=kind==="payables"?await paidMap(companyId,page,session):null;
 const returns=kind==="payables"?await require("./purchaseReturn").stateMap(companyId,page,session):null;
 const sum=async m=>{const r=await m.aggregate([{$match:scope},{$group:{_id:null,total:{$sum:{$toDecimal:"$totalPaise"}}}}]).session(session).option({maxTimeMS:10000});return r.length?BigInt(r[0].total.toString()):0n;};
 const billed=await sum(Invoice),settled=await sum(Payment),returned=await sum(Return);
 if(billed<0n||settled<0n||returned<0n||settled+returned>billed)fail("Supplier control balance is inconsistent.",409);
 return {supplierId:String(supplierId),supplierName:supplier.supplierName,coverage:"CONTROLLED_PURCHASE_INVOICES_ONLY",postingEnabled:enabled(),
 summary:{billedPaise:String(billed),paidPaise:String(settled),returnedPaise:String(returned),duePaise:String(billed-settled-returned)},
 rows:kind==="payables"?page.map(r=>({...require("./purchaseInvoice").view(r,paid.get(String(r._id)),returns.get(String(r._id))?.total),branchId:String(r.branchId)})):page.map(kind==="payments"?view:require("./purchaseReturn").view),
 next:rows.length>50?String(page[49]._id):null};
}
module.exports={enabled,parse,balance,planAllocations,paidMap,journalReference,save,list};
