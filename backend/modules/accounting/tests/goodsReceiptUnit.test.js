"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const crypto=require("node:crypto");
const mongoose=require("mongoose");
const {draftInput}=require("../services/procurement");
const {receiptInput,validateDraft}=require("../services/goodsReceipt");
const {movementData}=require("../../inventory/services/stockMovements");
const GoodsReceipt=require("../models/GoodsReceipt");
const id=()=>new mongoose.Types.ObjectId();
const companyId=String(id()),draftId=String(id()),inventoryId=String(id()),supplierId=String(id()),branchId=String(id());
test("Full receipt requires exact explicit company and draft confirmation; no quantity, actor, date or price override",()=>{
 const input={companyId,draftId,confirm:true};
 assert.equal(receiptInput(input,companyId),draftId);
 for(const bad of [{...input,confirm:false},{...input,quantity:10},{...input,actorId:draftId},{...input,receivedAt:"2000-01-01"},{...input,amount:50},{...input,draftId:"bad"}])
  assert.throws(()=>receiptInput(bad,companyId),{clientStatus:400});
 assert.throws(()=>receiptInput({...input,companyId:String(id())},companyId),{clientStatus:409});
});
test("Receipt cannot use an altered or legacy purchase draft",()=>{
 const input={companyId,requestKey:crypto.randomUUID(),supplierId,branchId,notes:"Estimate",lines:[{inventoryId,quantity:"250",amount:"70.05"}]};
 const d=draftInput(input,companyId);
 const saved={supplierId,branchId,notes:d.notes,draftTotalPaise:d.totalPaise,draftFingerprint:d.fingerprint,
  items:[{inventoryId,baseQuantity:250,draftAmountPaise:7005}],status:"DRAFT",paymentMethod:"CREDIT",paymentStatus:"UNPAID",invoiceNumber:""};
 assert.doesNotThrow(()=>validateDraft(saved));
 for(const bad of [{...saved,draftFingerprint:"bad"},{...saved,status:"RECEIVED"},{...saved,paymentStatus:"PAID"},{...saved,invoiceNumber:"INVOICE"},{...saved,items:[{...saved.items[0],baseQuantity:251}]}])
 assert.throws(()=>validateDraft(bad),{clientStatus:409});
});
test("Goods receipt records exact positive purchase movement and original draft reference",()=>{
 const inventory={_id:id(),organizationId:id(),branchId:id(),productId:id(),stockUnit:"GRAM"};
 const opts={kind:"receipt",actor:id(),referenceId:id()};
 const result=movementData(inventory,4,9,opts);
 assert.equal(result.quantity,5);assert.equal(result.movementType,"PURCHASE");assert.equal(result.referenceType,"PURCHASE");
 assert.equal(result.referenceId,opts.referenceId);assert.equal(result.performedBy,opts.actor);
 for(const n of [0,4])assert.throws(()=>movementData(inventory,4,n,opts));
 assert.throws(()=>movementData(inventory,4,9,{...opts,actor:null}));
});
test("Goods receipt model rejects unbalanced values, quantity mismatch and repeated stock records",async()=>{
 const source={_id:id(),organizationId:id(),branchId:id(),supplierId:id(),receivedAt:new Date(),receivedBy:id(),number:"GRN-TEST",purchaseNumber:"PD-TEST",estimatedTotalPaise:7005,
  lines:[{inventoryId:id(),productId:id(),name:"Test",unit:"GRAM",quantity:250,previousStock:10,newStock:260,estimatedPaise:7005}]};
 await new GoodsReceipt(source).validate();
 for(const bad of [{...source,estimatedTotalPaise:7004},{...source,lines:[{...source.lines[0],newStock:261}]},{...source,estimatedTotalPaise:14010,lines:[...source.lines,...source.lines]}])
  await assert.rejects(new GoodsReceipt(bad).validate());
});
