"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const mongoose=require("mongoose");
const StockMovement=require("../models/StockMovement");
const {movementData,recordMovement}=require("../services/stockMovements");
function mockInventoryHold(t,session,expectedId,expectedOrganization){
 const mongoose=require("mongoose");
 const connection=mongoose.connection;
 const old=Object.getOwnPropertyDescriptor(connection,"db");
 const state={hold:false,reads:0,error:null};
 Object.defineProperty(connection,"db",{configurable:true,writable:true,value:{
  collection(name){
   assert.equal(name,"inventories");
   return {async findOne(query,options){
    state.reads++;
    assert.equal(String(query._id),String(expectedId));
    assert.equal(String(query.organizationId),String(expectedOrganization));
    assert.equal(options.session,session);
    assert.deepEqual(options.projection,{financeStockHold:1});
    if(state.error)throw state.error;
    return {financeStockHold:state.hold};
   }};
  }
 }});
 t.after(()=>{if(old)Object.defineProperty(connection,"db",old);else delete connection.db;});
 return state;
}
const id=()=>new mongoose.Types.ObjectId();
const inventory={_id:id(),organizationId:id(),branchId:id(),productId:id(),variantId:null,stockUnit:"GRAM"};
const adjustment={kind:"adjustment",actor:id()};
test("manual adjustments preserve identity, direction, unit and actor without opening-stock inference",()=>{
 const result=movementData(inventory,100,250,adjustment);
 assert.equal(result.movementType,"ADJUSTMENT_IN");
 assert.equal(result.quantity,150);
 assert.equal(result.referenceId,inventory._id);
 assert.equal(result.organizationId,inventory.organizationId);
 assert.equal(result.branchId,inventory.branchId);
 assert.equal(result.stockUnit,"GRAM");
 assert.equal(result.performedBy,adjustment.actor);
 assert.equal(movementData(inventory,250,100,adjustment).movementType,"ADJUSTMENT_OUT");
 assert.equal(movementData(inventory,100,100,adjustment),null);
});
test("bad quantities, units, identities and missing actors or references fail closed",()=>{
 for(const n of [-1,0.5,Infinity,NaN,Number.MAX_SAFE_INTEGER+1,"1"])assert.throws(()=>movementData(inventory,n,2,adjustment));
 for(const bad of [{...inventory,stockUnit:"KG"},{...inventory,branchId:null},{...inventory,productId:"bad"}])assert.throws(()=>movementData(bad,1,2,adjustment));
 assert.throws(()=>movementData(inventory,1,2,{kind:"adjustment"}));
 assert.throws(()=>movementData(inventory,1,0,{kind:"order"}));
 assert.throws(()=>movementData(inventory,1,1,{kind:"order",referenceId:id()}));
});
test("order reservation and cancellation share original order reference; no inferred actor",()=>{
 const opts={kind:"order",referenceId:id()};
 const a=movementData(inventory,100,40,opts),b=movementData(inventory,40,100,opts);
 assert.equal(a.referenceId,b.referenceId);
 assert.equal(a.movementType,"ORDER");assert.equal(b.movementType,"ORDER_CANCELLATION");
 assert.equal(a.quantity,60);assert.equal(b.quantity,60);
 assert.equal(a.performedBy,null);
});
test("recording is transactional, no movement for unchanged quantity, provider errors propagate",async t=>{
 const session={inTransaction:()=>true};
 const held=mockInventoryHold(t,session,inventory._id,inventory.organizationId);
 let calls=0;
 t.mock.method(StockMovement,"create",async(rows,opts)=>{calls++;assert.equal(opts.session,session);return rows;});
 await assert.rejects(recordMovement(inventory,4,5,adjustment,{}),/transaction/);
 assert.equal(await recordMovement(inventory,4,4,adjustment,session),null);
 assert.equal(calls,0);
 assert.equal((await recordMovement(inventory,4,5,adjustment,session)).newStock,5);
 assert.equal(calls,1);
 assert.equal(held.reads,1);
 held.hold=true;
 await assert.rejects(recordMovement(inventory,4,5,adjustment,session),error=>error.clientStatus===409);
 assert.equal(calls,1);
 held.hold=false;
 held.error=Error("inventory read failed");
 await assert.rejects(recordMovement(inventory,4,5,adjustment,session),/inventory read failed/);
 assert.equal(calls,1);
 held.error=null;
 t.mock.restoreAll();
 t.mock.method(StockMovement,"create",async()=>{throw Error("write failed");});
 await assert.rejects(recordMovement(inventory,4,5,adjustment,session),/write failed/);
});
