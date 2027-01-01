"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {parse,cumulative,amountFor,positionPlan,journalReference,enabled}=require("../services/purchaseReturn");
const Return=require("../models/PurchaseReturn");
const id=n=>String(n).padStart(24,"0");
const input={companyId:id(1),invoiceId:id(2),noteNumber:"DN-001",total:"3.33",confirmReturned:true,lines:[{inventoryId:id(3),quantity:"1"}]};
const body=(m=input,pdf="%PDF-1.4\nTEST\n%%EOF")=>Buffer.from(JSON.stringify(m)+"\n"+pdf);
test("Exact return payload and canonical note replay; invalid evidence and quantity reject",()=>{
 const a=parse(body());assert.equal(a.totalPaise,333);assert.equal(a.lines[0].quantity,1);
 assert.equal(parse(body({...input,noteNumber:"dn-001"})).fingerprint,a.fingerprint);
 assert.notEqual(parse(body(input,"%PDF-1.4\nOther\n%%EOF")).fingerprint,a.fingerprint);
 assert.notEqual(journalReference(id(1),id(5),a.numberKey),journalReference(id(1),id(6),a.numberKey));
 for(const m of [{...input,confirmReturned:false},{...input,amountPaise:333},{...input,total:"3.333"},{...input,invoiceId:"foreign"},
 {...input,lines:[{inventoryId:id(3),quantity:"1.5"}]},{...input,lines:[{inventoryId:id(3),quantity:"0"}]},{...input,lines:[...input.lines,...input.lines]}])assert.throws(()=>parse(body(m)));
 assert.throws(()=>parse(body(input,"")),/PDF/);
 assert.equal(enabled(),false);
});
test("Cumulative proportional cost returns every paise exactly with residual on final return",()=>{
 const line={quantity:3,amountPaise:1000};
 assert.equal(amountFor(line,null,1),333);
 assert.equal(amountFor(line,{quantity:1,amountPaise:333},1),333);
 assert.equal(amountFor(line,{quantity:2,amountPaise:666},1),334);
 assert.equal(cumulative(line,3),1000);
 assert.throws(()=>amountFor(line,{quantity:2,amountPaise:666},2),/quantity/);
 assert.throws(()=>amountFor(line,{quantity:1,amountPaise:334},1),/history/);
 assert.throws(()=>amountFor({quantity:100,amountPaise:1},null,1),/zero/);
});
test("Only held reconciled company inventory can lose original cost and quantity; exact zero is allowed",()=>{
 const invoice={branchId:id(2)},line={productId:id(3),unit:"GRAM"};
 const position={organizationId:id(1),branchId:id(2),productId:id(3),unit:"GRAM",quantity:3,totalPaise:1000,receiptCount:2,returnCount:1};
 const stock={quantityOnHand:3,financeStockHold:true,financeCostRevision:3};
 assert.deepEqual(positionPlan(id(1),invoice,line,position,stock,1,333),{quantity:2,totalPaise:667,returnCount:2});
 assert.deepEqual(positionPlan(id(1),invoice,line,position,stock,3,1000),{quantity:0,totalPaise:0,returnCount:2});
 for(const [p,s,q,a] of [[{...position,organizationId:id(9)},stock,1,333],[position,{...stock,financeCostRevision:4},1,333],[position,{...stock,quantityOnHand:4},1,333],
 [position,{...stock,financeStockHold:false},1,333],[position,stock,4,1000],[position,stock,3,999],[position,stock,1,1000]])assert.throws(()=>positionPlan(id(1),invoice,line,p,s,q,a));
});
test("Purchase return model ensures physical and monetary movements reconcile",async()=>{
 const line={inventoryId:id(3),productId:id(4),unit:"GRAM",quantity:1,amountPaise:333,previousQuantity:3,newQuantity:2,previousCostPaise:1000,newCostPaise:667};
 const r={_id:id(10),organizationId:id(1),supplierId:id(5),branchId:id(6),invoiceId:id(2),journalId:id(7),postedBy:id(8),invoiceNumber:"INV-1",noteNumber:"DN-1",numberKey:"DN-1",fingerprint:"a".repeat(64),totalPaise:333,postedAt:new Date(),voucherNumber:"JRN-1",lines:[line]};
 await new Return(r).validate();
 await assert.rejects(new Return({...r,totalPaise:334}).validate(),/balances/);
 await assert.rejects(new Return({...r,lines:[{...line,newQuantity:1}]}).validate(),/balances/);
});
