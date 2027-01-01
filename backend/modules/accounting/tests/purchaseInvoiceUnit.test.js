"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {parse,enabled,planCost}=require("../services/purchaseInvoice");
const id=n=>String(n).padStart(24,"0");
const now=new Date("2027-01-01T10:00:00Z");
const base={companyId:id(1),receiptId:id(2),invoiceNumber:"INV 001",invoiceDate:"2027-01-01",total:"10.25",confirmNoSeparateCharges:true,lines:[{inventoryId:id(3),amount:"10.25"}]};
const body=(data=base,pdf="%PDF-1.4\nTEST\n%%EOF")=>Buffer.from(JSON.stringify(data)+"\n"+pdf);
test("Exact positive invoice amounts, invoice identity, PDF digest and normalized supplier number",()=>{
 const a=parse(body(),now);
 assert.equal(a.totalPaise,1025);assert.equal(a.lines[0].amountPaise,1025);assert.equal(a.numberKey,"INV 001");
 assert.equal(parse(body(),now).fingerprint,a.fingerprint);
 assert.notEqual(parse(body(base,"%PDF-1.4\nDifferent\n%%EOF"),now).fingerprint,a.fingerprint);
 assert.equal(enabled(),false);
});
test("Reject mismatch, extra fields, tax/charges confirmation, invalid dates and missing PDF",()=>{
 for(const data of [{...base,total:"10.24"},{...base,total:"10.255"},{...base,invoiceDate:"2027-02-30"},{...base,invoiceDate:"2027-01-02"},
  {...base,confirmNoSeparateCharges:false},{...base,taxPaise:100},{...base,actor:id(9)},{...base,invoiceNumber:"\u0000bad"},
  {...base,lines:[...base.lines,...base.lines],total:"20.50"},{...base,lines:[{inventoryId:id(3),amount:"0"}]},
  {...base,lines:[{inventoryId:id(3),amount:10.25}]}])assert.throws(()=>parse(body(data),now));
 assert.throws(()=>parse(body(base,""),now),/PDF/);
 assert.throws(()=>parse(body(base,"<html>bad</html>"),now),/PDF/);
});
test("Cost position starts from zero or continues exact verified quantity and cost without rounding",()=>{
 const company=id(1),branch=id(2),product=id(3);
 const receipt={productId:product,unit:"GRAM",previousStock:0,newStock:1200,quantity:1200};
 assert.deepEqual(planCost(company,branch,receipt,{quantityOnHand:1200},null,1025),{previousQuantity:0,previousCostPaise:0,receiptCount:0,newCostPaise:1025});
 const prior={organizationId:company,branchId:branch,productId:product,unit:"GRAM",quantity:1200,totalPaise:1025,receiptCount:1};
 const next={...receipt,previousStock:1200,newStock:1800,quantity:600};
 const stock={quantityOnHand:1800,financeStockHold:true,financeCostRevision:1};
 assert.equal(planCost(company,branch,next,stock,prior,499).newCostPaise,1524);
 for(const [physical,position] of [[stock,null],[{...stock,quantityOnHand:1799},prior],[stock,{...prior,quantity:1199}],[stock,{...prior,organizationId:id(9)}],[{...stock,financeCostRevision:2},prior],[stock,{...prior,totalPaise:Number.MAX_SAFE_INTEGER}]])assert.throws(()=>planCost(company,branch,next,physical,position,499));
});
test("Later controlled receipt can continue a returned position, including zero balance",()=>{
 const company=id(1),branch=id(2),product=id(3);
 const position={organizationId:company,branchId:branch,productId:product,unit:"GRAM",quantity:0,totalPaise:0,receiptCount:1,returnCount:1};
 const receipt={productId:product,unit:"GRAM",previousStock:0,newStock:1200,quantity:1200};
 assert.equal(planCost(company,branch,receipt,{quantityOnHand:1200,financeStockHold:true,financeCostRevision:2},position,1250).newCostPaise,1250);
 assert.throws(()=>planCost(company,branch,receipt,{quantityOnHand:1200,financeStockHold:true,financeCostRevision:1},position,1250));
});

test("Cost position schema accepts legacy missing return count and initializes valid new positions",async()=>{
 const Position=require("../models/InventoryCostPosition");
 const data={_id:id(4),organizationId:id(1),branchId:id(2),productId:id(3),unit:"GRAM",quantity:2000,totalPaise:45520,receiptCount:1};
 const legacy=new Position(data);
 await legacy.validate();
 assert.equal(legacy.returnCount,undefined);
 const fresh=new Position({...data,returnCount:0});
 await fresh.validate();
 assert.equal(fresh.returnCount,0);
 await new Position({...data,quantity:0,totalPaise:0,returnCount:1}).validate();
 for(const returnCount of [-1,1.5,Number.MAX_SAFE_INTEGER+1,null]){
  await assert.rejects(new Position({...data,returnCount}).validate(),/returnCount/);
 }
});
