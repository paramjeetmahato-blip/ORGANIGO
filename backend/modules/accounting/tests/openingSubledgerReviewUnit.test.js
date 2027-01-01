const test=require("node:test");
const assert=require("node:assert/strict");
const {stockSnapshot,review}=require("../services/openingSubledgerReview");
const c="100000000000000000000001",b="100000000000000000000002",p="100000000000000000000003",i="100000000000000000000004";
const branch={_id:b,branchName:"Own store",branchType:"OWN",isActive:true};
const product={_id:p,name:"Grocery",sellerType:"ORGANIGO"};
const row={_id:i,branchId:b,productId:p,quantityOnHand:2000,stockUnit:"GRAM",updatedAt:new Date("2026-12-31"),isActive:true};
const snapshot=stockSnapshot([row],[product],[branch]);
const input={companyId:c,snapshotKey:snapshot.key,values:[{inventoryId:i,value:"450.25"}]};
test("Opening valuation review reconciles exact total, never enables posting",()=>{
 assert.equal(snapshot.rows[0].eligible,true);
 const result=review(input,snapshot,c);
 assert.equal(result.inventoryValuePaise,"45025");assert.equal(result.reviewOnly,true);assert.equal(result.postingAllowed,false);
});
test("Changed snapshot, wrong company, duplicate or incomplete values fail closed",()=>{
 for(const patch of [{companyId:b},{snapshotKey:"a".repeat(64)},{values:[]},{values:[{inventoryId:p,value:"1"}]},{values:[{inventoryId:i,value:"1.001"}]},{values:[{inventoryId:i,value:1}]},{values:[{inventoryId:i,value:"0"}]},{values:[{inventoryId:i,value:"1"},{inventoryId:i,value:"2"}]},{postedBy:c}]){
  assert.throws(()=>review({...input,...patch},snapshot,c));
 }
 const changed=stockSnapshot([{...row,quantityOnHand:2001}],[product],[branch]);
 assert.throws(()=>review(input,changed,c),/changed/);
});
test("Unknown, partner, missing variant and fractional base unit records require review",()=>{
 for(const [r,pd,br] of [[row,{...product,sellerType:"PARTNER"},branch],[row,product,{...branch,branchType:"PARTNER"}],[{...row,quantityOnHand:1.5},product,branch],[{...row,variantId:c},product,branch],[{...row,updatedAt:null},product,branch]]){
  const s=stockSnapshot([r],[pd],[br]);assert.equal(s.rows[0].eligible,false);assert.throws(()=>review({...input,snapshotKey:s.key},s,c),/unresolved/);
 }
 assert.throws(()=>review(input,{...snapshot,truncated:true},c),/unresolved/);
});
