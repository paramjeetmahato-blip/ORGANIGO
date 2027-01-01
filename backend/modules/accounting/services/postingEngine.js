"use strict";
// Shared, internal company journal posting kernel. Domain services still own
// authorization policy, business evidence, source-specific rules and subledgers.
const mongoose=require("mongoose");
const Journal=require("../models/FinanceJournal");
const Account=require("../models/FinanceAccount");
const chart=require("../config/chartOfAccounts");
const ledgers=require("./financeLedgers");
const period=require("./financePeriod");
const {assertOwner,assertIndexes}=require("./financeJournal");
const general=require("./generalJournal");
const opening=require("./openingBalance");
const {allocateVoucher}=require("./financeVoucher");
const {validateRequestKey}=require("./financeReference");
const {recordSecurityEvent}=require("../../../utils/securityAuditService");
const {seal}=require("../../../utils/companyVault")("finance");
const db=name=>mongoose.connection.db.collection(name);
const reject=(status,message)=>{throw Object.assign(Error(message),{clientStatus:status});};
const oid=value=>mongoose.isObjectIdOrHexString(value);
const sources=new Set(["CAPITAL_IN","CAPITAL_OUT","EXPENSE","MANUAL_INCOME","FUNDS_TRANSFER","GENERAL_JOURNAL","OPENING_BALANCE","REVERSAL"]);
const fields=new Set(["reference","requestKey","requestFingerprint","externalReference","description","source","hasProof","contributorId","capitalAccountId","capitalAllocations","reversalOf","lines"]);
const liquid=["1000","1010"];
function requireTransaction(session,companyId){
 if(!session?.inTransaction?.()||!oid(companyId))reject(503,"Protected company posting transaction required.");
}
const cancellationId=(companyId,key)=>String(companyId)+":"+key;
async function lockCompanyFinance(companyId,session){
 requireTransaction(session,companyId);
 await db("companyfinancelocks").updateOne({_id:companyId},{$inc:{revision:1}},{session,upsert:true});
}
async function periodState(companyId,session){
 requireTransaction(session,companyId);
 const row=await db("companyfinancelocks").findOne({_id:companyId},{session,projection:{periodControl:1}});
 return row?.periodControl;
}
async function totals(session,match){
 requireTransaction(session,match?.companyId);
 if(Object.keys(match).some(k=>!["companyId","postingDate"].includes(k)))reject(503,"Invalid internal journal filter.");
 const rows=await Journal.aggregate([
  {$match:match},{$unwind:"$lines"},
  {$group:{_id:"$lines.accountId",net:{$sum:{$subtract:[{$toDecimal:"$lines.debitPaise"},{$toDecimal:"$lines.creditPaise"}]}}}}
 ]).session(session);
 return new Map(rows.map(r=>[String(r._id),BigInt(r.net.toString())]));
}
function validateLines(lines,accounts,companyId,{reversal=false}={}){
 if(!oid(companyId)||!Array.isArray(lines)||lines.length<2||lines.length>100)reject(409,"Invalid journal line count.");
 const allowed=new Map(accounts.filter(a=>a.companyId===undefined||(oid(a.companyId)&&String(a.companyId)===String(companyId))).map(a=>[String(a._id),a]));
 let debit=0n,credit=0n;
 for(const line of lines){
  if(!line||Object.keys(line).sort().join(",")!=="accountId,creditPaise,debitPaise"||!oid(line.accountId)||
   !Number.isSafeInteger(line.debitPaise)||!Number.isSafeInteger(line.creditPaise)||
   line.debitPaise<0||line.creditPaise<0||(line.debitPaise>0)===(line.creditPaise>0))reject(409,"Invalid journal amount or line fields.");
  const account=allowed.get(String(line.accountId));
  if(!account||(!reversal&&!account.isActive))reject(409,"Company ledger account unavailable.");
  debit+=BigInt(line.debitPaise);credit+=BigInt(line.creditPaise);
 }
 if(debit<=0n||debit!==credit||debit>BigInt(Number.MAX_SAFE_INTEGER))reject(409,"Invalid journal balance.");
 return {debit,credit};
}
function cashOutflows(lines,accounts,companyId){
 const liquidIds=new Set(liquid.map(code=>{
  const a=accounts.find(x=>x.code===code);
  if(!ledgers.permittedAccount(a,companyId,chart))reject(409,"Inactive or unavailable account.");
  return String(a._id);
 }));
 const outgoing=new Map();
 for(const line of lines)if(liquidIds.has(String(line.accountId))){
  const key=String(line.accountId);
  outgoing.set(key,(outgoing.get(key)||0n)+BigInt(line.creditPaise)-BigInt(line.debitPaise));
 }
 return outgoing;
}
function assertCashFloor(outgoing,net){
 for(const [key,n] of outgoing)if(n>0n&&(net.get(key)||0n)<n)reject(409,"Insufficient posted funds in this account.");
}
function validateData(data,domain=false){
 if(!data||typeof data!=="object"||Array.isArray(data)||Object.keys(data).some(k=>!fields.has(k)&&!((domain===true||domain==="PURCHASE_RETURN"||domain==="ORDER_COGS")&&k==="branchId"))||(!sources.has(data.source)&&!(domain===true&&data.source==="PURCHASE")&&!(domain==="SUPPLIER_PAYMENT"&&data.source==="SUPPLIER_PAYMENT")&&!(domain==="PURCHASE_RETURN"&&data.source==="PURCHASE_RETURN")&&!(domain==="ORDER_COGS"&&data.source==="ORDER_COGS")))
  reject(409,"Posting source or protected journal fields are not enabled.");
 if(typeof data.reference!=="string"||!data.reference||data.reference.length>180||
 typeof data.description!=="string"||!data.description.trim()||data.description.length>300)reject(409,"Invalid journal identity.");
 if((data.requestKey!==undefined)!==(data.requestFingerprint!==undefined)||
  (data.requestKey!==undefined&&(!validateRequestKey(data.requestKey)||data.requestKey!==data.requestKey.toLowerCase()||
  !/^[a-f0-9]{64}$/.test(data.requestFingerprint))))reject(409,"Invalid journal request identity.");
 if(data.source==="REVERSAL"?!oid(data.reversalOf):data.reversalOf!==undefined)reject(409,"Invalid reversal identity.");
}
// Source-specific accounting policy is enforced even if a future internal
// caller forgets the route-level account checks. Owner allocation, opening
// chain, proof authenticity and reversal eligibility remain domain rules.
function checkSourcePolicy(data,accounts,companyId){
 const rows=data.lines.map(l=>({line:l,account:accounts.find(a=>String(a._id)===String(l.accountId))}));
 if(data.source==="REVERSAL")return; // Historical source and exact inversion checked separately.
 if(data.source==="GENERAL_JOURNAL"){
  if(rows.some(r=>!general.permittedAccount(r.account,companyId,chart)))reject(409,"Inactive, unavailable or protected journal account.");
  return;
 }
 if(data.source==="OPENING_BALANCE"){
  if(data.hasProof!==true||rows.some(r=>!opening.permittedLine(r.account,r.line,companyId,chart)))reject(409,"Unavailable or protected opening account, or incorrect balance side.");
  return;
 }
 if(rows.length!==2||new Set(rows.map(r=>String(r.line.accountId))).size!==2)reject(409,"Invalid manual posting lines.");
 const dr=rows.find(r=>r.line.debitPaise>0)?.account,cr=rows.find(r=>r.line.creditPaise>0)?.account;
 const standard=(a,code)=>a?.code===code&&ledgers.permittedAccount(a,companyId,chart);
 const funds=a=>liquid.some(code=>standard(a,code));
 const category=(a,type)=>!!a&&ledgers.permittedCategory(data.source,a.code,chart)&&ledgers.permittedAccount(a,companyId,chart,type);
 const member=oid(data.contributorId);
 const valid=data.source==="CAPITAL_IN"?member&&funds(dr)&&standard(cr,"3000"):
  data.source==="CAPITAL_OUT"?member&&standard(dr,"3000")&&funds(cr):
  data.contributorId!==undefined?false:
  data.source==="PURCHASE"?data.hasProof===true&&oid(data.branchId)&&standard(dr,"1100")&&standard(cr,"2000"):
  data.source==="ORDER_COGS"?data.hasProof===false&&oid(data.branchId)&&standard(dr,"5000")&&standard(cr,"1100"):
  data.source==="PURCHASE_RETURN"?data.hasProof===true&&oid(data.branchId)&&standard(dr,"2000")&&standard(cr,"1100"):
  data.source==="SUPPLIER_PAYMENT"?data.hasProof===true&&standard(dr,"2000")&&funds(cr):
  data.source==="FUNDS_TRANSFER"?funds(dr)&&funds(cr):
  data.source==="EXPENSE"?category(dr,"EXPENSE")&&funds(cr):
  data.source==="MANUAL_INCOME"?funds(dr)&&category(cr,"REVENUE"):false;
 if(!valid)reject(409,"Invalid protected posting accounts.");
}
function lineIdentity(lines){
 return JSON.stringify(lines.map(l=>[String(l.accountId),l.debitPaise,l.creditPaise]));
}
function response(row,replayed=false){
 return {success:true,...(replayed?{replayed:true}:{}),id:row._id,reference:row.reference,
   voucherNumber:row.voucherNumber,voucherType:row.voucherType,financialYear:row.financialYear};
}
async function beginPosting(input){return beginPostingInternal(input);}
async function beginPostingInternal({companyId,actorId,session,preview=false,auditRequest={}},delivery=null){
 requireTransaction(session,companyId);
 if(!oid(actorId)||typeof preview!=="boolean")reject(403,"Invalid financial actor.");
 // The current engine is owner-only. A future Operations workflow must use an
 // explicitly authorized scoped entry point, not the owner's privileges.
 if(!delivery)await assertOwner(actorId,session);
 await assertIndexes();
 companyId=new mongoose.Types.ObjectId(companyId);
 const settings=await db("companysettings").findOne({_id:"platform-company"},{session,projection:{organizationId:1}});
 if(String(settings?.organizationId)!==String(companyId))reject(409,"Check active company and reload.");
 const org=await db("organizations").findOne({_id:companyId,isActive:true,approvalStatus:"APPROVED"},{session,projection:{_id:1}});
 if(!org)reject(409,"Check active company and reload.");
 if(!preview)await lockCompanyFinance(companyId,session);
 let accounts,committed=false;
 async function readAccounts(){
  requireTransaction(session,companyId);
  accounts??=Object.freeze((await Account.find(ledgers.scope(companyId)).session(session).lean()).map(Object.freeze));
  return accounts;
 }
 async function lookupRequest(input){
  requireTransaction(session,companyId);
  if(!input.requestKey)return null;
  if(!validateRequestKey(input.requestKey)||input.requestKey!==input.requestKey.toLowerCase()||
   !/^[a-f0-9]{64}$/.test(input.requestFingerprint))reject(409,"Invalid journal request identity.");
  if(await db("financecancelledrequests").findOne({_id:cancellationId(companyId,input.requestKey)},{session,projection:{_id:1}}))
   reject(409,"This transaction request was cancelled and cannot be posted.");
  const existing=await Journal.findOne({companyId,requestKey:input.requestKey}).select("+requestFingerprint").session(session).lean();
  if(!existing)return null;
  if(existing.requestFingerprint!==input.requestFingerprint)reject(409,"Request key already used with different transaction details.");
  if(preview)reject(409,"This transaction is already posted.");
  return response(existing,true);
 }
 async function checkPeriod(postingDate){
  requireTransaction(session,companyId);
  period.istDay(postingDate);
  period.assertOpen(await periodState(companyId,session),postingDate);
 }
 async function checkLines(data){
  const rows=await readAccounts();
  validateLines(data.lines,rows,companyId,{reversal:data.source==="REVERSAL"});
  checkSourcePolicy(data,rows,companyId);
  const outgoing=cashOutflows(data.lines,rows,companyId);
  if([...outgoing.values()].some(n=>n>0n))assertCashFloor(outgoing,await totals(session,{companyId}));
 }
 async function commitCore(data,postingDate,{pdf=Buffer.alloc(0)}={},allowPurchase=false){
  requireTransaction(session,companyId);
  if(preview||committed)reject(409,"Read-only or completed posting context.");
  validateData(data,allowPurchase);
  if(!Buffer.isBuffer(pdf)||pdf.length>5*1024*1024||(data.hasProof===true)!==Boolean(pdf.length)||
     (pdf.length&&(!/^%PDF-[12]\.\d/.test(pdf.subarray(0,8).toString("latin1"))||
       !pdf.subarray(-1024).toString("latin1").trimEnd().endsWith("%%EOF"))))reject(409,"Invalid journal proof.");
  // Domain rules are evaluated before this point by their dedicated handler.
  // Recheck shared invariants under the same lock before allocating a voucher.
  if(await lookupRequest(data))reject(409,"This transaction is already posted.");
  await checkPeriod(postingDate);
  await checkLines(data);
  if(data.source==="REVERSAL"){
   const original=await Journal.findOne({_id:data.reversalOf,companyId,source:{$in:[...sources].filter(s=>s!=="REVERSAL")}}).session(session).lean();
   if(!original||lineIdentity(original.lines.map(l=>({accountId:l.accountId,debitPaise:l.creditPaise,creditPaise:l.debitPaise})))!==lineIdentity(data.lines))
    reject(409,"Reversal must exactly invert the original company journal.");
  }
  const voucher=await allocateVoucher({companyId,source:data.source,postingDate,session});
  const [row]=await Journal.create([{...data,...voucher,companyId,postedBy:actorId,postingDate}],{session});
  if(pdf.length)await db("financeproofs").insertOne({_id:row._id,companyId,pdf:seal(pdf,row._id,"pdf")},{session});
  const audited=await recordSecurityEvent({actorId,actorRole:delivery?"rider":"superadmin",
    event:data.source==="REVERSAL"?"COMPANY_ENTRY_REVERSED":"COMPANY_ENTRY_POSTED",targetId:row._id,outcome:"SUCCESS"},auditRequest,session);
  if(audited!==true)reject(503,"Audit unavailable.");
  committed=true;
  return response(row);
 }
 async function commit(data,postingDate,options){return commitCore(data,postingDate,options,false);}
 async function commitPurchase(receipt,input,postingDate){
  if(!require("./purchaseInvoice").enabled()||String(receipt.organizationId)!==String(companyId)||
     String(receipt._id)!==input.receiptId||input.companyId!==String(companyId)||!oid(receipt.branchId)||
     !Number.isSafeInteger(input.totalPaise)||input.totalPaise<=0)reject(409,"Invalid protected purchase identity.");
  const rows=await readAccounts();
  const inv=rows.find(a=>a.code==="1100"),payable=rows.find(a=>a.code==="2000");
  if(!inv||!payable)reject(409,"Required purchase accounts unavailable.");
  return commitCore({reference:"PUR-"+String(companyId)+"-"+String(receipt._id),source:"PURCHASE",
   description:"Supplier invoice "+input.invoiceNumber,externalReference:input.invoiceNumber,
   branchId:receipt.branchId,hasProof:true,lines:[
    {accountId:inv._id,debitPaise:input.totalPaise,creditPaise:0},
    {accountId:payable._id,debitPaise:0,creditPaise:input.totalPaise}]},postingDate,{pdf:input.pdf},true);
 }
 async function commitSupplierPayment(input,postingDate){
  const service=require("./supplierPayment");
  if(!service.enabled()||input.companyId!==String(companyId)||!oid(input.supplierId)||
    !liquid.includes(input.fund)||!Number.isSafeInteger(input.totalPaise)||input.totalPaise<=0)reject(409,"Invalid protected supplier payment identity.");
  const rows=await readAccounts(),payable=rows.find(a=>a.code==="2000"),fund=rows.find(a=>a.code===input.fund);
  if(!payable||!fund)reject(409,"Required supplier payment accounts unavailable.");
  const net=await totals(session,{companyId});
  if((net.get(String(payable._id))||0n)>-BigInt(input.totalPaise))reject(409,"Supplier payable control balance is insufficient.");
  return commitCore({reference:service.journalReference(companyId,input.referenceKey),source:"SUPPLIER_PAYMENT",
   description:"Supplier payment "+input.reference,externalReference:input.reference,hasProof:true,lines:[
   {accountId:payable._id,debitPaise:input.totalPaise,creditPaise:0},{accountId:fund._id,debitPaise:0,creditPaise:input.totalPaise}]},
   postingDate,{pdf:input.pdf},"SUPPLIER_PAYMENT");
 }
 async function commitPurchaseReturn(invoice,input,postingDate){
  const service=require("./purchaseReturn");
  if(!service.enabled()||String(invoice.organizationId)!==String(companyId)||String(invoice._id)!==input.invoiceId||
    input.companyId!==String(companyId)||!oid(invoice.supplierId)||!oid(invoice.branchId)||!Number.isSafeInteger(input.totalPaise)||input.totalPaise<=0)reject(409,"Invalid protected purchase return identity.");
  const rows=await readAccounts(),payable=rows.find(a=>a.code==="2000"),inv=rows.find(a=>a.code==="1100");
  if(!payable||!inv)reject(409,"Required return accounts unavailable.");
  const net=await totals(session,{companyId}),amount=BigInt(input.totalPaise);
  if((net.get(String(payable._id))||0n)>-amount||(net.get(String(inv._id))||0n)<amount)reject(409,"Inventory or supplier control balance is insufficient.");
  return commitCore({reference:service.journalReference(companyId,invoice.supplierId,input.numberKey),source:"PURCHASE_RETURN",
   description:"Purchase return "+input.noteNumber,externalReference:input.noteNumber,branchId:invoice.branchId,hasProof:true,lines:[
   {accountId:payable._id,debitPaise:input.totalPaise,creditPaise:0},{accountId:inv._id,debitPaise:0,creditPaise:input.totalPaise}]},
   postingDate,{pdf:input.pdf},"PURCHASE_RETURN");
 }
 if(delivery){
  // This context is never returned to the caller. Delivery can only post its own
  // fixed two-line journal, derived from persisted order/reservation evidence.
  await checkPeriod(delivery.postedAt);
  const rows=await readAccounts(),inv=rows.find(a=>a.code==="1100"),cost=rows.find(a=>a.code==="5000");
  if(!ledgers.permittedAccount(inv,companyId,chart,"ASSET")||!ledgers.permittedAccount(cost,companyId,chart,"EXPENSE"))
   reject(409,"Required delivery cost accounts unavailable.");
  const amount=delivery.totalPaise;
  if(!amount)return null;
  const net=await totals(session,{companyId});
  if((net.get(String(inv._id))||0n)<BigInt(amount))reject(409,"Inventory control balance is insufficient.");
  return commitCore({reference:"COGS-"+String(delivery.orderId),source:"ORDER_COGS",description:"Delivered order carrying cost",
   branchId:delivery.branchId,hasProof:false,lines:[{accountId:cost._id,debitPaise:amount,creditPaise:0},{accountId:inv._id,debitPaise:0,creditPaise:amount}]},
   delivery.postedAt,{},"ORDER_COGS");
 }
 return Object.freeze({readAccounts,lookupRequest,checkPeriod,checkLines,commit,commitPurchase,commitSupplierPayment,commitPurchaseReturn});
}
// Sole rider entry point: no account, amount, source or company supplied by caller.
async function postDeliveryCost({orderId,actorId,session,auditRequest={}}){
 const service=require("./orderCostReservations");
 if(!service.enabled())return null;
 const {readDelivery,finishDelivery}=require("./orderCostDelivery");
 const delivery=await readDelivery({orderId,actorId,session});
 if(!delivery)return null;
 const journal=await beginPostingInternal({companyId:delivery.companyId,actorId,session,auditRequest},delivery);
 await finishDelivery(delivery,journal,session);
 return journal;
}
module.exports={postDeliveryCost,beginPosting,lockCompanyFinance,periodState,cancellationId,totals,validateLines,cashOutflows,assertCashFloor,validateData,checkSourcePolicy};
