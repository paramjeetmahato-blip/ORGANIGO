"use strict";
const {displayRate}=require("./inventoryValuation");
const {reconcile}=require("./orderCostReconciliation");
const LIMIT=500, STOCK_LIMIT=2000, MOVEMENT_LIMIT=5000, VALUATION_PAGE_SIZE=20;
const key=v=>String(v);
const whole=v=>Number.isSafeInteger(v)&&v>=0;
const positive=v=>whole(v)&&v>0;
const fail=(message,clientStatus=409)=>{throw Object.assign(Error(message),{clientStatus});};
const sourceByType={invoices:"PURCHASE",payments:"SUPPLIER_PAYMENT",returns:"PURCHASE_RETURN"};
function valuationPage(query){
 if(!query||Object.keys(query).some(k=>k!=="valuationPage"))fail("Unexpected reconciliation filters.",400);
 const raw=query.valuationPage??"1";
 if(typeof raw!=="string"||! /^[1-9][0-9]{0,2}$/.test(raw)||Number(raw)>Math.ceil(STOCK_LIMIT/VALUATION_PAGE_SIZE))fail("Invalid valuation page.",400);
 return Number(raw);
}
function summarize(data,page=1){
 const issues=new Map(),badPositions=new Set();
 const positionCodes=new Set(["INVALID_COST_POSITION","INVENTORY_IDENTITY_MISMATCH","COST_POSITION_MISMATCH","PHYSICAL_STOCK_MISMATCH","MOVEMENT_HISTORY_MISMATCH","MISSING_COST_POSITION","ORDER_MOVEMENT_MISMATCH"]);

 function issue(code,id){if(positionCodes.has(code))badPositions.add(key(id));const i=issues.get(code)||{code,count:0,samples:[]};i.count++;if(i.samples.length<10&&id!=null)i.samples.push(key(id));issues.set(code,i);}
 const expected=new Map(), invoiceMap=new Map(), receiptMap=new Map(data.receipts.map(r=>[key(r._id),r]));
 const journals=new Map(data.journals.map(j=>[key(j._id),j])),used=new Set(), proofIds=new Set(data.proofs.map(p=>key(p._id)));
 let purchased=0n,returned=0n,paid=0n,costed=0n;
 const ac=data.accounts;
 function journal(row,kind){
  const id=key(row.journalId),j=journals.get(id),n=row.totalPaise;
  const lines=kind==="invoices"?[[ac["1100"],n,0],[ac["2000"],0,n]]:
   kind==="returns"?[[ac["2000"],n,0],[ac["1100"],0,n]]:[[ac["2000"],n,0],[ac[row.fund],0,n]];
  const actual=Array.isArray(j?.lines)?j.lines.map(l=>[key(l.accountId),l.debitPaise,l.creditPaise]):[];
  if(!j||used.has(id)||j.source!==sourceByType[kind]||j.voucherNumber!==row.voucherNumber||
     (kind!=="payments"&&key(j.branchId)!==key(row.branchId))||
     !proofIds.has(id)||actual.length!==2||
     lines.some(([a,d,c])=>!a||!actual.some(l=>l[0]===key(a)&&l[1]===d&&l[2]===c)))issue("JOURNAL_OR_PROOF_MISMATCH",row._id);
  used.add(id);
 }
 function validLines(row,field){
  const lines=row[field];return positive(row.totalPaise)&&Array.isArray(lines)&&lines.length>=1&&lines.length<=50&&
   new Set(lines.map(l=>key(field==="allocations"?l.invoiceId:l.inventoryId))).size===lines.length&&
   lines.every(l=>positive(l.amountPaise)&&(field==="allocations"||positive(l.quantity)))&&
   lines.reduce((n,l)=>n+BigInt(l.amountPaise),0n)===BigInt(row.totalPaise);
 }
 function stockKey(branch,product){return key(branch)+":"+key(product);}
 const movementMap=new Map(),movementBySource=new Map();
 const sourceKey=(branch,product,reference)=>stockKey(branch,product)+":"+key(reference);
 for(const m of data.movements){
  const k=stockKey(m.branchId,m.productId);
  if(m.variantId!=null)continue;
  const list=movementMap.get(k)||[];list.push(m);movementMap.set(k,list);
  const source=sourceKey(m.branchId,m.productId,m.referenceId),matches=movementBySource.get(source)||[];matches.push(m);movementBySource.set(source,matches);
 }
 const expectedMoves=new Map();
 function recordMove(row,l,kind){
  const inv=key(l.inventoryId),record=expected.get(inv)||{branchId:key(row.branchId),productId:key(l.productId),unit:l.unit,quantity:0n,cost:0n,receipts:0,returns:0};
  if(record.branchId!==key(row.branchId)||record.productId!==key(l.productId)||record.unit!==l.unit)issue("INVENTORY_IDENTITY_MISMATCH",inv);
  const sign=kind==="invoices"?1n:-1n;
  if(!whole(l.previousQuantity)||!whole(l.newQuantity)||BigInt(l.newQuantity)-BigInt(l.previousQuantity)!==sign*BigInt(l.quantity))issue("SOURCE_MOVEMENT_MISMATCH",row._id);
  record.quantity+=sign*BigInt(l.quantity);record.cost+=sign*BigInt(l.amountPaise);
  if(sign===1n)record.receipts++;else record.returns++;
  expected.set(inv,record);
  const list=movementBySource.get(sourceKey(row.branchId,l.productId,row._id))||[];
  const matches=list.filter(m=>key(m.referenceId)===key(row._id)&&m.movementType===(sign===1n?"PURCHASE":"PURCHASE_RETURN")&&
   m.referenceType===(sign===1n?"PURCHASE":"RETURN")&&m.quantity===l.quantity&&m.stockUnit===l.unit&&
   m.previousStock===l.previousQuantity&&m.newStock===l.newQuantity);
  if(matches.length!==1)issue("SOURCE_MOVEMENT_MISMATCH",row._id);
  else expectedMoves.set(key(matches[0]._id),true);
 }
 for(const r of data.invoices){
  if(!validLines(r,"lines")){issue("INVALID_INVOICE_TOTALS",r._id);continue;}
  purchased+=BigInt(r.totalPaise);journal(r,"invoices");
  const receipt=receiptMap.get(key(r._id));
  if(!receipt||key(receipt.supplierId)!==key(r.supplierId)||key(receipt.branchId)!==key(r.branchId)||
    !Array.isArray(receipt.lines)||receipt.lines.length!==r.lines.length||
    r.lines.some(l=>!receipt.lines.some(g=>key(g.inventoryId)===key(l.inventoryId)&&key(g.productId)===key(l.productId)&&g.unit===l.unit&&g.quantity===l.quantity&&g.previousStock===l.previousQuantity&&g.newStock===l.newQuantity)))
   issue("RECEIPT_MISMATCH",r._id);
  invoiceMap.set(key(r._id),{row:r,due:BigInt(r.totalPaise),returns:new Map()});
  for(const l of r.lines)recordMove(r,l,"invoices");
 }
 for(const r of data.returns){
  if(!validLines(r,"lines")){issue("INVALID_RETURN_TOTALS",r._id);continue;}
  returned+=BigInt(r.totalPaise);journal(r,"returns");
  const invoice=invoiceMap.get(key(r.invoiceId));
  if(!invoice||key(invoice.row.supplierId)!==key(r.supplierId)||key(invoice.row.branchId)!==key(r.branchId))issue("RETURN_INVOICE_MISMATCH",r._id);
  else {
   invoice.due-=BigInt(r.totalPaise);
   for(const l of r.lines){
    const original=invoice.row.lines.find(i=>key(i.inventoryId)===key(l.inventoryId));
    if(!original||key(original.productId)!==key(l.productId)||original.unit!==l.unit){issue("RETURN_ITEM_MISMATCH",r._id);continue;}
    const k=key(l.inventoryId),prev=invoice.returns.get(k)||{quantity:0n,amount:0n};
    prev.quantity+=BigInt(l.quantity);prev.amount+=BigInt(l.amountPaise);invoice.returns.set(k,prev);
   }
  }
  for(const l of r.lines)recordMove(r,l,"returns");
 }
 for(const r of data.payments){
  if(!validLines(r,"allocations")){issue("INVALID_PAYMENT_TOTALS",r._id);continue;}
  paid+=BigInt(r.totalPaise);journal(r,"payments");
  for(const a of r.allocations){
   const invoice=invoiceMap.get(key(a.invoiceId));
   if(!invoice||key(invoice.row.supplierId)!==key(r.supplierId)||key(invoice.row.branchId)!==key(a.branchId))issue("PAYMENT_INVOICE_MISMATCH",r._id);
   else invoice.due-=BigInt(a.amountPaise);
  }
 }
 for(const [id,i] of invoiceMap){
  if(i.due<0n)issue("NEGATIVE_INVOICE_DUE",id);
  for(const [item,p] of i.returns){
   const l=i.row.lines.find(l=>key(l.inventoryId)===item);
   if(p.quantity>BigInt(l.quantity)||p.amount!==BigInt(l.amountPaise)*p.quantity/BigInt(l.quantity))issue("RETURN_COST_MISMATCH",id);
  }
 }
 const {reserved,delivered}=reconcile(data,{expected,expectedMoves,journals,used,proofIds,issue});
 for(const j of data.journals)if(!used.has(key(j._id)))issue("ORPHAN_CONTROLLED_JOURNAL",j._id);
 const stocks=new Map(data.stocks.map(s=>[key(s._id),s])),positions=new Map(data.positions.map(p=>[key(p._id),p]));
 for(const [id,p] of positions){
  if(!whole(p.totalPaise)||!whole(p.quantity)||!positive(p.receiptCount)||!whole(p.returnCount??0)||(!p.quantity&&p.totalPaise!==0)||!["GRAM","MILLILITRE","PIECE"].includes(p.unit)){issue("INVALID_COST_POSITION",id);continue;}
  costed+=BigInt(p.totalPaise);
  const e=expected.get(id),s=stocks.get(id);
  if(!e||e.branchId!==key(p.branchId)||e.productId!==key(p.productId)||e.unit!==p.unit||
    e.quantity!==BigInt(p.quantity)||e.cost!==BigInt(p.totalPaise)||e.receipts!==p.receiptCount||e.returns!==(p.returnCount??0))issue("COST_POSITION_MISMATCH",id);
  if(!s||key(s.branchId)!==key(p.branchId)||key(s.productId)!==key(p.productId)||s.variantId!=null||s.stockUnit!==p.unit||s.financeStockHold!==true||
    s.quantityOnHand!==p.quantity||s.financeCostRevision!==p.receiptCount+(p.returnCount??0)||!whole(s.financeOrderRevision??0)||(s.financeOrderRevision??0)!==(e?.orderMoves??0))issue("PHYSICAL_STOCK_MISMATCH",id);
  const list=movementMap.get(stockKey(p.branchId,p.productId))||[];
  if(list.length!==p.receiptCount+(p.returnCount??0)+(e?.orderMoves??0)||list.some(m=>!expectedMoves.has(key(m._id))))issue("MOVEMENT_HISTORY_MISMATCH",id);
 }
 for(const id of expected.keys())if(!positions.has(id))issue("MISSING_COST_POSITION",id);
 let uncosted=0;
 for(const s of data.stocks)if(!positions.has(key(s._id))){
  if(s.financeStockHold===true||s.financeCostRevision!==undefined)issue("MISSING_COST_POSITION",s._id);
  if(s.quantityOnHand!==0)uncosted++;
 }
 const unbilled=data.receipts.filter(r=>!invoiceMap.has(key(r._id))).length;
 const due=purchased-returned-paid, expectedCost=purchased-returned-delivered;
 const availableCost=costed;costed+=reserved;
 const inventoryGL=BigInt(data.inventoryGL),payableGL=BigInt(data.payableGL);
 if(costed!==expectedCost||inventoryGL!==costed)issue("INVENTORY_CONTROL_DIFFERENCE");
 if(payableGL!==due)issue("PAYABLE_CONTROL_DIFFERENCE");
 if(data.cogsGL!==undefined&&BigInt(data.cogsGL)!==delivered)issue("COGS_CONTROL_DIFFERENCE");
 const exceptions=[...issues.values()];
 const names=new Map();
 for(const receipt of data.receipts)for(const l of (Array.isArray(receipt.lines)?receipt.lines:[]))if(typeof l.name==="string"&&l.name.trim()&&!names.has(key(l.inventoryId)))names.set(key(l.inventoryId),l.name.slice(0,160));
 const ordered=[...data.positions].sort((a,b)=>key(a._id).localeCompare(key(b._id)));
 const valuationRows=ordered.slice((page-1)*VALUATION_PAGE_SIZE,page*VALUATION_PAGE_SIZE).map(p=>{
  const id=key(p._id),s=stocks.get(id);
  const valid=whole(p.quantity)&&whole(p.totalPaise)&&(p.quantity!==0||p.totalPaise===0)&&["GRAM","MILLILITRE","PIECE"].includes(p.unit);
  return {id,branchId:key(p.branchId),productId:key(p.productId),name:names.get(id)||null,unit:p.unit,
    costedQuantity:whole(p.quantity)?p.quantity:null,physicalQuantity:whole(s?.quantityOnHand)?s.quantityOnHand:null,
    carryingPaise:whole(p.totalPaise)?String(p.totalPaise):null,rate:valid?displayRate(p.quantity,p.totalPaise,p.unit):null,
    recordStatus:valid&&!badPositions.has(id)?"MATCHED_RECORD":"REVIEW_REQUIRED"};
 });
 const valuation={page,pageSize:VALUATION_PAGE_SIZE,total:ordered.length,hasMore:page*VALUATION_PAGE_SIZE<ordered.length,rows:valuationRows};
 return {readOnly:true,coverage:data.reservations?.length?"CONTROLLED_PURCHASES_AND_COSTED_ORDERS_CURRENT_SNAPSHOT":"CONTROLLED_PURCHASES_CURRENT_SNAPSHOT",status:exceptions.length?"REVIEW_REQUIRED":unbilled||uncosted?"PENDING_COVERAGE":data.invoices.length?"MATCHED_CONTROLLED":"NO_CONTROLLED_ACTIVITY",
  counts:{invoices:data.invoices.length,returns:data.returns.length,payments:data.payments.length,costPositions:data.positions.length,unbilledReceipts:unbilled,stockWithoutCostPosition:uncosted},
  amounts:Object.fromEntries(Object.entries({purchased,returned,paid,due,expectedCost,costed,inventoryGL,payableGL,inventoryDifference:inventoryGL-costed,payableDifference:payableGL-due,...(data.reservations!==undefined?{availableCost,reservedCost:reserved,deliveredCost:delivered,cogsGL:BigInt(data.cogsGL??0)}:{})}).map(([k,v])=>[k,String(v)])),exceptions,valuation};
}
async function read(db,companyId,session,page=1){
 if(!companyId||!session?.inTransaction?.())fail("Protected reconciliation snapshot required.",503);
 const opt={session,maxTimeMS:10000};
 async function readRows(collection,filter,projection,max=LIMIT){
  const rows=await db.collection(collection).find(filter,{...opt,projection}).limit(max+1).toArray();
  if(rows.length>max)fail("Reconciliation snapshot exceeds the safe review limit. Batch reconciliation is required.");
  return rows;
 }
 const scope={organizationId:companyId};
 const accounts=await readRows("financeaccounts",{companyId:{$exists:false},code:{$in:["1000","1010","1100","2000","5000"]}},{code:1,type:1},5);
 const types={"1000":"ASSET","1010":"ASSET","1100":"ASSET","2000":"LIABILITY","5000":"EXPENSE"};
 if(accounts.length!==5||new Set(accounts.map(a=>a.code)).size!==5||accounts.some(a=>types[a.code]!==a.type))fail("Initialize standard accounts before reconciliation.");
 const ac=Object.fromEntries(accounts.map(a=>[a.code,a._id]));
 const fields={supplierId:1,branchId:1,journalId:1,voucherNumber:1,totalPaise:1};
 const invoices=await readRows("purchaseinvoices",scope,{...fields,lines:1});
 const returns=await readRows("purchasereturns",scope,{...fields,invoiceId:1,lines:1});
 const payments=await readRows("supplierpayments",scope,{...fields,fund:1,allocations:1});
 const receipts=await readRows("goodsreceipts",scope,{supplierId:1,branchId:1,lines:1});
 const positions=await readRows("inventorycostpositions",scope,{branchId:1,productId:1,unit:1,quantity:1,totalPaise:1,receiptCount:1,returnCount:1},STOCK_LIMIT);
 const stocks=await readRows("inventories",scope,{branchId:1,productId:1,variantId:1,stockUnit:1,quantityOnHand:1,financeStockHold:1,financeCostRevision:1,financeOrderRevision:1},STOCK_LIMIT);
 const movements=await readRows("stockmovements",scope,{branchId:1,productId:1,variantId:1,movementType:1,referenceType:1,referenceId:1,quantity:1,stockUnit:1,previousStock:1,newStock:1},MOVEMENT_LIMIT);
 const reservations=await readRows("ordercostreservations",scope,{organizationId:1,branchId:1,state:1,lines:1,totalPaise:1,releaseMovements:1,deliveredAt:1,deliveredBy:1,journalId:1,voucherNumber:1});
 const orders=reservations.length?await readRows("orders",{_id:{$in:reservations.map(r=>r._id)},"store.organizationId":companyId},{store:1,items:1,paymentMethod:1,paymentStatus:1,status:1,riderId:1,riderAssignmentStatus:1,riderCompletedAt:1}):[];
 const journals=await readRows("financejournals",{companyId,source:{$in:[...Object.values(sourceByType),"ORDER_COGS"]}},{source:1,branchId:1,voucherNumber:1,lines:1,reference:1,postingDate:1,postedBy:1,hasProof:1},LIMIT*4);
 const proofs=await readRows("financeproofs",{companyId,_id:{$in:journals.map(j=>j._id)}},{_id:1},LIMIT*3);
 const ledger=await db.collection("financejournals").aggregate([{$match:{companyId,"lines.accountId":{$in:[ac["1100"],ac["2000"],ac["5000"]]}}},{$unwind:"$lines"},{$match:{"lines.accountId":{$in:[ac["1100"],ac["2000"],ac["5000"]]}}},{$group:{_id:"$lines.accountId",debit:{$sum:{$toDecimal:"$lines.debitPaise"}},credit:{$sum:{$toDecimal:"$lines.creditPaise"}}}}],opt).toArray();
 const net=id=>{const l=ledger.find(x=>key(x._id)===key(id));return l?BigInt(l.debit.toString())-BigInt(l.credit.toString()):0n;};
 const result=summarize({accounts:ac,invoices,returns,payments,receipts,positions,stocks,movements,journals,proofs,inventoryGL:net(ac["1100"]),payableGL:-net(ac["2000"]),cogsGL:net(ac["5000"]),reservations,orders},page);
 const branchIds=new Set(result.valuation.rows.map(r=>r.branchId));
 const ids=positions.filter(p=>branchIds.has(key(p.branchId))).map(p=>p.branchId);
 const branches=ids.length?await readRows("branches",{organizationId:companyId,_id:{$in:ids}},{branchName:1},VALUATION_PAGE_SIZE):[];
 const labels=new Map(branches.map(b=>[key(b._id),b.branchName]));
 result.valuation.rows=result.valuation.rows.map(r=>({...r,branchName:labels.get(r.branchId)||null}));
 return result;
}
module.exports={read,summarize,valuationPage};
