"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {summarize,read,valuationPage}=require("../services/procurementReconciliation");
function fixture(){
 const accounts={"1000":"cash","1010":"bank","1100":"inv","2000":"ap"};
 const common={branchId:"b",supplierId:"s",voucherNumber:"V"};
 const item={inventoryId:"stock",productId:"p",unit:"PIECE"};
 const purchase={...item,quantity:10,amountPaise:1000,previousQuantity:0,newQuantity:10};
 const returned={...item,quantity:2,amountPaise:200,previousQuantity:10,newQuantity:8};
 return {accounts,
  invoices:[{...common,_id:"i",journalId:"ji",totalPaise:1000,lines:[purchase]}],
  receipts:[{...common,_id:"i",lines:[{...item,quantity:10,previousStock:0,newStock:10}]}],
  returns:[{...common,_id:"r",invoiceId:"i",journalId:"jr",totalPaise:200,lines:[returned]}],
  payments:[{...common,_id:"pmt",journalId:"jp",fund:"1010",totalPaise:300,allocations:[{invoiceId:"i",branchId:"b",amountPaise:300}]}],
  stocks:[{_id:"stock",branchId:"b",productId:"p",variantId:null,stockUnit:"PIECE",quantityOnHand:8,financeStockHold:true,financeCostRevision:2}],
  positions:[{_id:"stock",branchId:"b",productId:"p",unit:"PIECE",quantity:8,totalPaise:800,receiptCount:1,returnCount:1}],
  movements:[{_id:"m1",branchId:"b",productId:"p",movementType:"PURCHASE",referenceType:"PURCHASE",referenceId:"i",quantity:10,previousStock:0,newStock:10,stockUnit:"PIECE"},
   {_id:"m2",branchId:"b",productId:"p",movementType:"PURCHASE_RETURN",referenceType:"RETURN",referenceId:"r",quantity:2,previousStock:10,newStock:8,stockUnit:"PIECE"}],
  journals:[
   {_id:"ji",branchId:"b",source:"PURCHASE",voucherNumber:"V",lines:[{accountId:"inv",debitPaise:1000,creditPaise:0},{accountId:"ap",debitPaise:0,creditPaise:1000}]},
   {_id:"jr",branchId:"b",source:"PURCHASE_RETURN",voucherNumber:"V",lines:[{accountId:"ap",debitPaise:200,creditPaise:0},{accountId:"inv",debitPaise:0,creditPaise:200}]},
   {_id:"jp",source:"SUPPLIER_PAYMENT",voucherNumber:"V",lines:[{accountId:"ap",debitPaise:300,creditPaise:0},{accountId:"bank",debitPaise:0,creditPaise:300}]}],
  proofs:[{_id:"ji"},{_id:"jr"},{_id:"jp"}],inventoryGL:800n,payableGL:500n};
}
test("Controlled procurement matches exact invoice, return, payment, physical and journal balances",()=>{
 const state=fixture(),result=summarize(state);
 assert.equal(result.status,"MATCHED_CONTROLLED");
 assert.deepEqual(result.amounts,{purchased:"1000",returned:"200",paid:"300",due:"500",expectedCost:"800",costed:"800",inventoryGL:"800",payableGL:"500",inventoryDifference:"0",payableDifference:"0"});
 assert.deepEqual(result.exceptions,[]);
 assert.deepEqual(state,fixture());
});
test("A balanced total does not hide document, proof, movement or stock exceptions",()=>{
 for(const [edit,code] of [
  [s=>s.proofs.pop(),"JOURNAL_OR_PROOF_MISMATCH"],
  [s=>s.journals[0].lines[0].accountId="bank","JOURNAL_OR_PROOF_MISMATCH"],
  [s=>s.movements[1].quantity=3,"SOURCE_MOVEMENT_MISMATCH"],
  [s=>s.positions[0].receiptCount=2,"COST_POSITION_MISMATCH"],
  [s=>s.stocks[0].quantityOnHand=7,"PHYSICAL_STOCK_MISMATCH"],
  [s=>s.payments[0].supplierId="other","PAYMENT_INVOICE_MISMATCH"],
  [s=>s.receipts[0].branchId="other","RECEIPT_MISMATCH"],
  [s=>s.inventoryGL=799n,"INVENTORY_CONTROL_DIFFERENCE"],
  [s=>s.payableGL=499n,"PAYABLE_CONTROL_DIFFERENCE"]
 ]){
  const s=fixture();edit(s);const result=summarize(s);
  assert.equal(result.status,"REVIEW_REQUIRED");assert.ok(result.exceptions.some(e=>e.code===code),code);
 }
});
test("Incomplete coverage and empty data are explicitly not certified",()=>{
 const s=fixture();s.stocks.push({_id:"old",quantityOnHand:10});s.receipts.push({_id:"unbilled"});
 assert.equal(summarize(s).status,"PENDING_COVERAGE");
 const empty=fixture();for(const k of ["invoices","receipts","returns","payments","stocks","positions","movements","journals","proofs"])empty[k]=[];
 empty.inventoryGL=0n;empty.payableGL=0n;
 assert.equal(summarize(empty).status,"NO_CONTROLLED_ACTIVITY");
});
test("Read requires transaction and refuses oversized snapshots",async()=>{
 await assert.rejects(read({},"company",null),/Protected/);
 const db={collection(name){return {find(){return {limit(n){return {async toArray(){return Array(n).fill({});}};}};}};}};
 await assert.rejects(read(db,"company",{inTransaction:()=>true}),/safe review limit/);
});

test("Valuation page shows exact carrying value and flags inconsistent records",()=>{
 const s=fixture();
 s.receipts[0].lines[0].name="Rice";
 const row=summarize(s).valuation.rows[0];
 assert.equal(row.name,"Rice");assert.equal(row.carryingPaise,"800");
 assert.deepEqual(row.rate,{unit:"piece",paise:"100"});
 assert.equal(row.recordStatus,"MATCHED_RECORD");
 s.stocks[0].quantityOnHand=7;
 assert.equal(summarize(s).valuation.rows[0].recordStatus,"REVIEW_REQUIRED");
 assert.equal(summarize(s,2).valuation.rows.length,0);
 assert.equal(summarize(s,2).amounts.costed,"800");
});
test("Valuation filters accept bounded page only; scope overrides and malformed input reject",()=>{
 assert.equal(valuationPage({}),1);assert.equal(valuationPage({valuationPage:"100"}),100);
 for(const q of [{companyId:"foreign"},{valuationPage:"0"},{valuationPage:"101"},{valuationPage:"1.5"},{valuationPage:["1","2"]},{valuationPage:1}])assert.throws(()=>valuationPage(q));
});

test("Costed orders reconcile reserved value as owned inventory, delivery as COGS, and cancellation at original cost",()=>{
 const id=n=>n.toString(16).padStart(24,"0"),s=fixture();
 const company=id(1),branch=id(2),product=id(3),orderId=id(4),rider=id(5),when=new Date("2026-12-31T12:00:00Z");
 for(const row of [...s.invoices,...s.returns,...s.receipts,...s.stocks,...s.positions,...s.movements,...s.journals])if(row.branchId==="b")row.branchId=branch;
 for(const row of [...s.stocks,...s.positions,...s.movements,...s.invoices.flatMap(x=>x.lines),...s.returns.flatMap(x=>x.lines),...s.receipts.flatMap(x=>x.lines)])row.productId=product;
 s.payments[0].allocations[0].branchId=branch;
 const order={_id:orderId,store:{organizationId:company,branchId:branch},paymentMethod:"COD",status:"Order Placed",items:[{productId:product,quantity:3}]};
 const reservation={_id:orderId,organizationId:company,branchId:branch,state:"RESERVED",totalPaise:300,lines:[{inventoryId:"stock",productId:product,unit:"PIECE",quantity:3,amountPaise:300,movementId:"mo"}]};
 s.orders=[order];s.reservations=[reservation];s.accounts["5000"]="cogs";s.cogsGL=0n;
 s.stocks[0].quantityOnHand=5;s.stocks[0].financeOrderRevision=1;s.positions[0].quantity=5;s.positions[0].totalPaise=500;
 s.movements.push({_id:"mo",branchId:branch,productId:product,referenceId:orderId,referenceType:"ORDER",movementType:"ORDER",quantity:3,stockUnit:"PIECE",previousStock:8,newStock:5});
 let r=summarize(s);assert.equal(r.status,"MATCHED_CONTROLLED");assert.equal(r.amounts.costed,"800");assert.equal(r.amounts.reservedCost,"300");
 const released=structuredClone(s);released.orders[0].status="Cancelled";released.reservations[0].state="RELEASED";released.reservations[0].releaseMovements=[{inventoryId:"stock",movementId:"mr"}];
 released.movements.push({...released.movements.at(-1),_id:"mr",movementType:"ORDER_CANCELLATION",previousStock:5,newStock:8});released.stocks[0].quantityOnHand=8;released.stocks[0].financeOrderRevision=2;released.positions[0].quantity=8;released.positions[0].totalPaise=800;
 assert.equal(summarize(released).status,"MATCHED_CONTROLLED");
 Object.assign(order,{status:"Delivered",paymentStatus:"Paid",riderAssignmentStatus:"COMPLETED",riderId:rider,riderCompletedAt:when});
 Object.assign(reservation,{state:"DELIVERED",deliveredAt:when,deliveredBy:rider,journalId:"jc",voucherNumber:"JRN/2026-27/000004"});
 s.journals.push({_id:"jc",source:"ORDER_COGS",reference:"COGS-"+orderId,branchId:branch,postedBy:rider,postingDate:when,hasProof:false,voucherNumber:reservation.voucherNumber,lines:[{accountId:"cogs",debitPaise:300,creditPaise:0},{accountId:"inv",debitPaise:0,creditPaise:300}]});
 s.inventoryGL=500n;s.cogsGL=300n;
 r=summarize(s);assert.equal(r.status,"MATCHED_CONTROLLED");assert.equal(r.amounts.deliveredCost,"300");assert.equal(r.amounts.inventoryDifference,"0");
 for(const corrupt of [x=>x.movements.at(-1).quantity=2,x=>x.journals.at(-1).voucherNumber="wrong",x=>x.orders[0].status="Cancelled",x=>x.cogsGL=299n,x=>x.stocks[0].financeOrderRevision=0]){
  const broken=structuredClone(s);corrupt(broken);assert.equal(summarize(broken).status,"REVIEW_REQUIRED");
 }
});
