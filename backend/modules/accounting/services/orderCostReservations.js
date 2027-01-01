"use strict";
// Real transactional reservation kernel, intentionally confined to disposable
// automated-test databases. Checkout/cancellation integration remains gated.
const mongoose=require("mongoose");
const plan=require("./orderCostPlan");
const {movementData,requireTransaction}=require("../../inventory/services/stockMovements");
const StockMovement=require("../../inventory/models/StockMovement");
const fail=message=>{throw Object.assign(Error(message),{status:409,clientStatus:409});};
const oid=v=>new mongoose.Types.ObjectId(v);
const db=name=>mongoose.connection.db.collection(name);
const same=(a,b)=>String(a)===String(b);
function enabled(){
 const c=mongoose.connection;
 return process.env.NODE_ENV==="test"&&c.host==="127.0.0.1"&&
  /^order_cost_test_[a-f0-9]{24}$/.test(c.name??"")&&
  /^mongodb:\/\/127\.0\.0\.1:\d+\/\?replicaSet=[a-zA-Z0-9_-]+$/.test(process.env.COMMERCE_TEST_URI??"");
}
function guard(session){
 if(!enabled())fail("Order cost reservation is not activated outside isolated automated tests.");
 requireTransaction(session);
}
async function context(order,session,{release=false}={}){
 guard(session);
 const scope=plan.identity(order), organizationId=oid(scope.organizationId),branchId=oid(scope.branchId),_id=oid(scope.orderId);
 const opt={session};
 const settings=await db("companysettings").findOne({_id:"platform-company"},opt);
 const branch=await db("branches").findOne({_id:branchId,organizationId,branchType:"OWN",...(!release?{isActive:true}:{})},opt);
 if(!same(settings?.organizationId,organizationId)||!branch)fail("Only the platform company's own branch is supported.");
 // Serialize with the existing company finance lock. No actor privilege substitution.
 await db("companyfinancelocks").updateOne({_id:organizationId},{$inc:{revision:1}},{...opt,upsert:true});
 return {scope,organizationId,branchId,_id,opt};
}
async function itemState(ctx,item){
 const {organizationId,branchId,opt}=ctx;
 const filter={organizationId,branchId,productId:oid(item.productId),variantId:null,stockUnit:item.unit};
 const stock=await db("inventories").findOne(filter,opt);
 if(!stock)fail("Inventory is unavailable.");
 const position=await db("inventorycostpositions").findOne({_id:stock._id},opt);
 plan.validatePosition(ctx.scope,item,stock,position);
 const moveScope={organizationId,branchId,productId:filter.productId,variantId:null};
 const moves=db("stockmovements");
 const counts=await moves.aggregate([{$match:moveScope},{$group:{_id:"$movementType",n:{$sum:1}}}],opt).toArray();
 const n=new Map(counts.map(r=>[r._id,r.n]));
 const orders=(n.get("ORDER")??0)+(n.get("ORDER_CANCELLATION")??0);
 if((n.get("PURCHASE")??0)!==position.receiptCount||(n.get("PURCHASE_RETURN")??0)!==(position.returnCount??0)||
   orders!==(stock.financeOrderRevision??0)||counts.some(r=>!["PURCHASE","PURCHASE_RETURN","ORDER","ORDER_CANCELLATION"].includes(r._id)))
  fail("Inventory movement history is not reconciled.");
 return {stock,position,filter};
}
async function change(ctx,state,next){
 const {stock,position,filter}=state,{opt}=ctx;
 const revision=stock.financeOrderRevision??0;
 const oldRevision=stock.financeOrderRevision===undefined?{$exists:false}:revision;
 const result=await db("inventories").updateOne({_id:stock._id,...filter,quantityOnHand:stock.quantityOnHand,
  financeStockHold:true,financeCostRevision:stock.financeCostRevision,financeOrderRevision:oldRevision},
  {$set:{quantityOnHand:next.quantity,financeOrderRevision:revision+1,updatedAt:new Date()}},opt);
 if(result.matchedCount!==1)fail("Physical stock changed.");
 const updated=await db("inventorycostpositions").updateOne({_id:position._id,organizationId:ctx.organizationId,
  branchId:ctx.branchId,productId:position.productId,unit:position.unit,quantity:position.quantity,totalPaise:position.totalPaise,
  receiptCount:position.receiptCount,returnCount:position.returnCount===undefined?{$exists:false}:position.returnCount},
  {$set:{quantity:next.quantity,totalPaise:next.totalPaise}},opt);
 if(updated.matchedCount!==1)fail("Inventory cost changed.");
 const [movement]=await StockMovement.create([movementData(stock,stock.quantityOnHand,next.quantity,{kind:"order",referenceId:ctx._id})],opt);
 return movement._id;
}
async function reserve(order,session){
 const ctx=await context(order,session);
 const collection=db("ordercostreservations");
 // Never silently accept a duplicate or a changed payload.
 if(await collection.findOne({_id:ctx._id},ctx.opt))fail("An order cost reservation already exists.");
 const lines=[];
 for(const item of ctx.scope.items){
  const state=await itemState(ctx,item);
  const {line,next}=plan.reserveLine(ctx.scope,item,state.stock,state.position);
  const movementId=await change(ctx,state,next);
  lines.push({...line,inventoryId:oid(line.inventoryId),productId:oid(line.productId),movementId});
 }
 const reservation={_id:ctx._id,organizationId:ctx.organizationId,branchId:ctx.branchId,
  state:"RESERVED",lines,totalPaise:plan.total(lines),createdAt:new Date()};
 await collection.insertOne(reservation,ctx.opt);
 return reservation;
}
async function release(order,session){
 const ctx=await context(order,session,{release:true}),collection=db("ordercostreservations");
 const row=await collection.findOne({_id:ctx._id,organizationId:ctx.organizationId,branchId:ctx.branchId,state:"RESERVED"},ctx.opt);
 if(!row||row.lines.length!==ctx.scope.items.length||plan.total(row.lines)!==row.totalPaise)fail("No matching active cost reservation.");
 const lines=new Map(row.lines.map(l=>[String(l.productId),l]));
 if(lines.size!==row.lines.length)fail("Invalid reservation lines.");
 const releaseMovements=[];
 for(const item of ctx.scope.items){
  const state=await itemState(ctx,item);
  const next=plan.releaseLine(ctx.scope,item,state.stock,state.position,lines.get(item.productId));
  const movementId=await change(ctx,state,next);
  releaseMovements.push({inventoryId:state.stock._id,movementId});
 }
 const updated=await collection.updateOne({_id:row._id,organizationId:ctx.organizationId,branchId:ctx.branchId,state:"RESERVED"},
  {$set:{state:"RELEASED",releasedAt:new Date(),releaseMovements}},ctx.opt);
 if(updated.matchedCount!==1)fail("Cost reservation changed.");
 return {orderId:row._id,totalPaise:row.totalPaise,state:"RELEASED"};
}
// Integrate with the existing scoped stock transaction, never replace ordinary
// stock handling when disabled. Mixed held/unheld orders fail atomically.
async function tryMove(order,sign,session){
 if(!enabled()||!order.store?.branchId)return false;
 guard(session);
 const _id=oid(order._id),opt={session};
 if(sign===1){
  const existing=await db("ordercostreservations").findOne({_id},opt);
  if(!existing)return false;
  const saved=await db("orders").findOne({_id,status:"Cancelled"},opt);
  if(!saved)fail("Cancellation must be persisted in this transaction.");
  await release(saved,session);
  return true;
 }
 if(sign!==-1)fail("Invalid stock direction.");
 let held=false;
 for(const item of order.items){
  const stock=await db("inventories").findOne({organizationId:oid(order.store.organizationId),branchId:oid(order.store.branchId),
   productId:oid(item.rawProductId||item.productId),variantId:null},{...opt,projection:{financeStockHold:1}});
  if(stock?.financeStockHold===true){held=true;break;}
 }
 if(!held)return false;
 await reserve(order,session);
 return true;
}
module.exports={enabled,reserve,release,tryMove};
