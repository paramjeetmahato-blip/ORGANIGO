"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),crypto=require("node:crypto");
const mongoose=require("mongoose");
const service=require("../services/orderCostReservations");
const engine=require("../services/postingEngine");
const recon=require("../services/procurementReconciliation");
const Journal=require("../models/FinanceJournal"),Account=require("../models/FinanceAccount"),Audit=require("../../../models/SecurityAudit");
const {initializeAccounts}=require("../services/financeJournal");
const {allocateVoucher}=require("../services/financeVoucher");
const {istDay}=require("../services/financePeriod");
const StockMovement=require("../../inventory/models/StockMovement");
const uri=process.env.COMMERCE_TEST_URI;
test("delivery posting: gated outside disposable testing; generic journal cannot inject COGS",async()=>{
 assert.equal(service.enabled(),false);
 assert.equal(await engine.postDeliveryCost({}),null);
 assert.throws(()=>engine.validateData({source:"ORDER_COGS",reference:"TEST",description:"Test",lines:[]}),{clientStatus:409});
});
test("isolated COD reservation, cancellation, delivery, COGS reconciliation and rollback",{skip:!uri},async t=>{
 assert.match(uri,/^mongodb:\/\/127\.0\.0\.1:\d+\/\?replicaSet=[a-zA-Z0-9_-]+$/);
 const id=()=>new mongoose.Types.ObjectId(),name="order_cost_test_"+id();
 await mongoose.connect(uri,{dbName:name,serverSelectionTimeoutMS:4000});
 const old=process.env.COMPANY_SETTINGS_KEY;
 process.env.COMPANY_SETTINGS_KEY=crypto.randomBytes(32).toString("hex");
 t.after(async()=>{try{if(mongoose.connection.name===name)await mongoose.connection.dropDatabase();}finally{
  await mongoose.disconnect();if(old===undefined)delete process.env.COMPANY_SETTINGS_KEY;else process.env.COMPANY_SETTINGS_KEY=old;
 }});
 assert.equal(service.enabled(),true);
 const db=n=>mongoose.connection.db.collection(n),tx=fn=>mongoose.connection.transaction(fn);
 const org=id(),branch=id(),product=id(),inventory=id(),owner=id(),rider=id(),otherRider=id(),supplier=id(),receipt=id();
 await db("users").insertMany([
  {_id:owner,phone:"9000000001",role:"superadmin",isActive:true},
  {_id:rider,phone:"9000000002",role:"rider",isActive:true},
  {_id:otherRider,phone:"9000000003",role:"rider",isActive:true}
 ]);
 await initializeAccounts(owner);await Audit.init();await StockMovement.init();
 await db("companysettings").insertOne({_id:"platform-company",organizationId:org});
 await db("organizations").insertOne({_id:org,isActive:true,approvalStatus:"APPROVED"});
 await db("branches").insertOne({_id:branch,organizationId:org,branchType:"OWN",isActive:true});
 await db("riderprofiles").insertMany([{userId:rider,organizationId:org,branchId:branch,accountStatus:"ACTIVE"},{userId:otherRider,organizationId:org,branchId:id(),accountStatus:"ACTIVE"}]);
 await db("inventories").insertOne({_id:inventory,organizationId:org,branchId:branch,productId:product,variantId:null,stockUnit:"PIECE",quantityOnHand:7,isActive:true,financeStockHold:true,financeCostRevision:1});
 await db("inventorycostpositions").insertOne({_id:inventory,organizationId:org,branchId:branch,productId:product,unit:"PIECE",quantity:7,totalPaise:1001,receiptCount:1,returnCount:0});
 await db("ordercostreservations").createIndex({organizationId:1,branchId:1,state:1});
 await db("orders").createIndex({orderId:1});
 const {moveStock}=require("../../../config/commerce");
 await StockMovement.create({organizationId:org,branchId:branch,productId:product,variantId:null,movementType:"PURCHASE",quantity:7,previousStock:0,newStock:7,stockUnit:"PIECE",referenceType:"PURCHASE",referenceId:receipt,performedBy:owner,reason:"Synthetic receipt"});
 // Synthetic pre-existing valid controlled purchase, not an actual supplier bill.
 const accounts=Object.fromEntries((await Account.find({}).lean()).map(a=>[a.code,a._id]));
 const now=new Date();
 const journal=await tx(async session=>{
  const voucher=await allocateVoucher({companyId:org,source:"PURCHASE",postingDate:now,session});
  const [j]=await Journal.create([{...voucher,reference:"TEST-PUR-"+receipt,companyId:org,branchId:branch,source:"PURCHASE",description:"Synthetic fixture purchase",postedBy:owner,postingDate:now,hasProof:true,lines:[{accountId:accounts["1100"],debitPaise:1001,creditPaise:0},{accountId:accounts["2000"],debitPaise:0,creditPaise:1001}]}],{session});
  await db("financeproofs").insertOne({_id:j._id,companyId:org},{session});
  return j;
 });
 const base={inventoryId:inventory,productId:product,unit:"PIECE",quantity:7};
 await db("goodsreceipts").insertOne({_id:receipt,organizationId:org,branchId:branch,supplierId:supplier,lines:[{...base,previousStock:0,newStock:7}]});
 await db("purchaseinvoices").insertOne({_id:receipt,organizationId:org,branchId:branch,supplierId:supplier,journalId:journal._id,voucherNumber:journal.voucherNumber,totalPaise:1001,lines:[{...base,amountPaise:1001,previousQuantity:0,newQuantity:7}]});
 const review=()=>tx(s=>recon.read(mongoose.connection.db,org,s));
 const order=qty=>({_id:id(),store:{organizationId:org,branchId:branch},items:[{productId:product,quantity:qty}],paymentMethod:"Cash on Delivery",paymentStatus:"Pending - Cash on Delivery",status:"Order Placed",riderId:rider});
 async function place(o){await tx(async s=>{await moveStock(o,-1,s);await db("orders").insertOne(o,{session:s});});}
 async function cancel(o){await tx(async s=>{await db("orders").updateOne({_id:o._id},{$set:{status:"Cancelled"}},{session:s});await moveStock(o,1,s);});}
 async function complete(o,actor=rider){return tx(async s=>{
  const time=new Date();const result=await db("orders").updateOne({_id:o._id,status:"Out for Delivery"},{$set:{status:"Delivered",paymentStatus:"Paid",paidAt:time,riderCompletedAt:time,riderAssignmentStatus:"COMPLETED"}},{session:s});
  assert.equal(result.modifiedCount,1);return engine.postDeliveryCost({orderId:o._id,actorId:actor,session:s});
 });}
 assert.equal((await review()).status,"MATCHED_CONTROLLED");
 const first=order(3);await place(first);
 let snapshot=await review();
 assert.equal(snapshot.status,"MATCHED_CONTROLLED");assert.equal(snapshot.amounts.reservedCost,"429");assert.equal(snapshot.amounts.availableCost,"572");assert.equal(snapshot.amounts.inventoryGL,"1001");
 await cancel(first);snapshot=await review();assert.equal(snapshot.status,"MATCHED_CONTROLLED");assert.equal(snapshot.amounts.reservedCost,"0");assert.equal(snapshot.amounts.availableCost,"1001");
 const second=order(3);await place(second);
 await db("orders").updateOne({_id:second._id},{$set:{status:"Out for Delivery"}});
 await assert.rejects(complete(second,otherRider),/Verified completed delivery/);
 await db("companyfinancelocks").updateOne({_id:org},{$set:{periodControl:{version:1,lockedThrough:istDay(new Date())}}});
 await assert.rejects(complete(second),/period is locked/);
 await db("companyfinancelocks").updateOne({_id:org},{$unset:{periodControl:""}});
 const auditCreate=Audit.create;
 try{Audit.create=async()=>{throw Error("forced audit failure");};await assert.rejects(complete(second),/forced audit failure/);}
 finally{Audit.create=auditCreate;}
 assert.equal((await db("orders").findOne({_id:second._id})).status,"Out for Delivery");
 assert.equal(await Journal.countDocuments({source:"ORDER_COGS"}),0);
 const result=await complete(second);
 const cogs=await Journal.findById(result.id).lean();
 assert.deepEqual(cogs.lines.map(l=>[String(l.accountId),l.debitPaise,l.creditPaise]),[[String(accounts["5000"]),429,0],[String(accounts["1100"]),0,429]]);
 assert.equal(String(cogs.postedBy),String(rider));
 assert.equal(await Audit.countDocuments({actorId:rider,actorRole:"rider",event:"COMPANY_ENTRY_POSTED",targetId:cogs._id}),1);
 assert.equal(cogs.voucherSequence,journal.voucherSequence+1);
 await assert.rejects(tx(s=>engine.postDeliveryCost({orderId:second._id,actorId:rider,session:s})),/active cost reservation/);
 await assert.rejects(tx(s=>engine.beginPosting({companyId:org,actorId:rider,session:s})),/access denied/i);
 assert.equal(await Journal.countDocuments({source:"ORDER_COGS"}),1);
 snapshot=await review();
 assert.equal(snapshot.status,"MATCHED_CONTROLLED");assert.equal(snapshot.amounts.reservedCost,"0");assert.equal(snapshot.amounts.deliveredCost,"429");assert.equal(snapshot.amounts.inventoryGL,"572");
 await db("ordercostreservations").updateOne({_id:second._id},{$set:{voucherNumber:"tampered"}});
 assert.equal((await review()).status,"REVIEW_REQUIRED");
});
