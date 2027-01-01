const test=require("node:test");
const assert=require("node:assert/strict");
const crypto=require("node:crypto");
const {supplierInput,draftInput,paise,code,inventoryPipeline}=require("../services/procurement");
const companyId="a".repeat(24), branchId="b".repeat(24), supplierId="c".repeat(24),inventoryId="d".repeat(24);
const supplier={companyId,requestKey:crypto.randomUUID(),name:"  Fresh   Supply  ",type:"FARMER",phone:""};
const draft={companyId,requestKey:crypto.randomUUID(),branchId,supplierId,notes:"",lines:[{inventoryId,quantity:"2000",amount:"450.25"}]};
test("Supplier registration accepts canonical identity and rejects financial or actor injection",()=>{
 const x=supplierInput(supplier,companyId);
 assert.equal(x.name,"Fresh Supply");
 assert.equal(x.fingerprint,supplierInput({...supplier,name:"Fresh Supply"},companyId).fingerprint);
 assert.equal(code("SUP",companyId,x.key),code("SUP",companyId,x.key));
 assert.notEqual(code("SUP",companyId,x.key),code("SUP",branchId,x.key));
 for(const payload of [{...supplier,openingBalance:10},{...supplier,actorId:branchId},{...supplier,phone:"abc"},{...supplier,type:"ADMIN"},{...supplier,name:"\x00test"}])assert.throws(()=>supplierInput(payload,companyId),{clientStatus:400});
 assert.throws(()=>supplierInput({...supplier,companyId:branchId},companyId),{clientStatus:409});
});
test("Purchase draft uses exact paise, whole base units and bounded unique lines",()=>{
 const result=draftInput(draft,companyId);
 assert.equal(result.totalPaise,45025);
 assert.equal(result.lines[0].quantity,2000);
 assert.equal(paise("0.01"),1);
 for(const amount of ["0","-1","1.001","1e3","01","1,000","1000000001",1])assert.throws(()=>paise(amount),{clientStatus:400});
 for(const payload of [{...draft,taxAmount:1},{...draft,status:"RECEIVED"},{...draft,lines:[...draft.lines,...draft.lines]},{...draft,lines:[{...draft.lines[0],quantity:"1.5"}]},{...draft,lines:[{...draft.lines[0],stockUnit:"GRAM"}]}])assert.throws(()=>draftInput(payload,companyId),{clientStatus:400});
 assert.throws(()=>draftInput({...draft,lines:[{...draft.lines[0],amount:"1000000000"},{inventoryId:"e".repeat(24),quantity:"1",amount:"1"}]},companyId),{clientStatus:400});
 assert.notEqual(result.fingerprint,draftInput({...draft,lines:[{...draft.lines[0],amount:"450.26"}]},companyId).fingerprint);
});
test("Stock listing pipeline restricts company, branch, own seller and active base-unit records",()=>{
 const pipeline=inventoryPipeline(companyId,branchId,null,[inventoryId]);
 assert.equal(pipeline[0].$match.organizationId,companyId);
 assert.equal(pipeline[0].$match.branchId,branchId);
 assert.equal(pipeline[0].$match.variantId,null);
 assert.equal(pipeline[0].$match.isActive,true);
 assert.equal(pipeline[4].$match["product.sellerType"],"ORGANIGO");
});

test("Controlled purchase model prevents receipt status, amount tampering and liability in a draft",async()=>{
 const Purchase=require("../../../models/Purchase");
 const source={organizationId:companyId,branchId,supplierId,purchaseNumber:"PD-TEST",items:[{productId:"e".repeat(24),inventoryId,productName:"Test",quantity:2000,unit:"GRAM",baseQuantity:2000,baseUnit:"GRAM",purchaseRate:450.25/2000,totalAmount:450.25,draftAmountPaise:45025}],subtotal:450.25,totalAmount:450.25,draftTotalPaise:45025,draftFingerprint:"f".repeat(64),status:"DRAFT"};
 await new Purchase(source).validate();
 for(const input of [{...source,status:"RECEIVED"},{...source,dueAmount:450.25},{...source,draftTotalPaise:45024},{...source,items:[{...source.items[0],draftAmountPaise:45024}]}])await assert.rejects(new Purchase(input).validate(),/Controlled purchase draft/);
 const legacy={...source,items:[{...source.items[0]}]};delete legacy.draftFingerprint;delete legacy.draftTotalPaise;delete legacy.items[0].draftAmountPaise;delete legacy.items[0].inventoryId;
 await new Purchase({...legacy,status:"RECEIVED",dueAmount:450.25}).validate();
});
