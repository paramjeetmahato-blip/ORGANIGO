"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const mongoose=require("mongoose");
const Subscription=require("../models/Subscription");
const Delivery=require("../models/SubscriptionDelivery");
const Payment=require("../models/SubscriptionPayment");
const Ledger=require("../models/SubscriptionLedger");
const {normalizeDraftRequest,fingerprint,prepareEnrollment}=require("../utils/subscriptionEnrollment");
const {publicDraft,insertPreparedDraft}=require("../utils/subscriptionDraftPersistence");
const oid=()=>new mongoose.Types.ObjectId();
const now=new Date("2026-12-29T00:00:00Z");

function fixture(overrides={}) {
  const offer={_id:oid(),organizationId:oid(),branchId:oid(),productId:oid(),storePriceId:oid(),packId:oid(),__v:4,
    department:"Fresh",pricingMode:"DYNAMIC",enabled:true,publicationStatus:"PUBLISHED",purchaseMode:"BOTH",
    allowedFrequencies:["DAILY","ALTERNATE_DAYS","CUSTOM_DAYS"],discountType:"PERCENTAGE",discountValue:1000,
    maximumSubscribers:20,minimumDurationDays:1,allowPause:true,allowSkip:true,paymentMode:"PER_DELIVERY",
    schedulePolicy:{category:"PRODUCE",entitlements:[7,15,30],maxPauseDays:30,slots:[
      {code:"AM",label:"Morning",start:"06:00",end:"08:00",cutoffDaysBefore:1,cutoffTime:"21:00"}]}};
  const listing={filter:Object.fromEntries(["organizationId","branchId","productId","storePriceId","packId"].map(k=>[k,offer[k]])),
    department:"Fresh",productName:"Isolated test produce",variantId:null,availableQuantity:100,
    unitPaise:10000,purchasePaise:6000,additionalCostPaise:500,minimumMarginBps:0};
  const address={_id:oid(),houseNo:"12",area:"Test street",city:"Test city",state:"Test state",pincode:"123456",latitude:22.5,longitude:85.8};
  const input={requestId:"8c756f2c-30bd-4f71-9132-7fbc4ebf6d16",offerId:String(offer._id),addressId:String(address._id),
    quantity:2,startDate:"2027-01-01",frequency:"DAILY",deliveryDays:[],entitlement:7,slotCode:"AM",paymentPreference:"VERIFIED_ADVANCE"};
  return {customerId:String(oid()),offer,listing,address,input,now,...overrides};
}
test("strict enrollment request excludes client pricing, payment status, customer and store IDs",()=>{
  const {input}=fixture();
  for(const extra of [{amountReceivedPaise:1},{paymentStatus:"PAID"},{customerId:String(oid())},{branchId:String(oid())},{quantity:"2"},{entitlement:0},{paymentPreference:"UPI"},{requestId:"abc"},{deliveryDays:[1]}]){
    assert.throws(()=>normalizeDraftRequest({...input,...extra}));
  }
  assert.equal(fingerprint(normalizeDraftRequest({...input,frequency:"CUSTOM_DAYS",deliveryDays:[1,3]})),
    fingerprint(normalizeDraftRequest({...input,frequency:"CUSTOM_DAYS",deliveryDays:[3,1]})));
});
test("unpublished offers remain closed",()=>{
  const f=fixture();
  assert.throws(()=>prepareEnrollment({...f,offer:{...f.offer,publicationStatus:"DRAFT"}}),/not open/);
});
test("server-built draft has fixed delivery count, exact product estimates and zero payment obligation",async()=>{
  const f=fixture();
  const p=prepareEnrollment(f);
  assert.equal(p.rows.length,7);
  assert.equal(p.rows[6].date,"2027-01-07");
  assert.equal(p.subscription.enrollment.quotedUnitPaise,9000);
  assert.equal(p.subscription.enrollment.productSubtotalPaise,18000);
  assert.equal(p.subscription.enrollment.estimatedProductSubtotalPaise,126000);
  assert.equal(p.subscription.nextDeliveryAt,null);
  const doc=new Subscription(p.subscription);
  await doc.validate();
  const data=publicDraft(doc.toObject());
  assert.equal(data.paymentStatus,"UNPAID");
  assert.equal(data.paidEntitlements,0);
  assert.equal(data.quote.finalPayable,false);
  assert.equal(data.activationAvailable,false);
  assert.equal("address" in data,false);
  assert.equal("requestHash" in data,false);
});
test("different offer, branch, product, pack, address or unavailable quantity rejected",()=>{
  const f=fixture();
  for(const field of ["organizationId","branchId","productId","storePriceId","packId"]){
    assert.throws(()=>prepareEnrollment({...f,listing:{...f.listing,filter:{...f.listing.filter,[field]:oid()}}}),/listing changed/);
  }
  assert.throws(()=>prepareEnrollment({...f,listing:{...f.listing,availableQuantity:1}}),/unavailable/);
  assert.throws(()=>prepareEnrollment({...f,address:{...f.address,_id:oid()}}),/identity/);
  assert.throws(()=>prepareEnrollment({...f,address:{...f.address,latitude:null}}),/location/);
});
test("alternate-day and selected-weekday cadence is reused",()=>{
  const f=fixture();
  const alt=prepareEnrollment({...f,input:{...f.input,frequency:"ALTERNATE_DAYS"}});
  assert.equal(alt.rows.at(-1).date,"2027-01-13");
  const custom=prepareEnrollment({...f,input:{...f.input,frequency:"CUSTOM_DAYS",deliveryDays:[1,3,5]}});
  assert.equal(custom.rows.at(-1).date,"2027-01-15");
});
test("existing fixed kitchen vs dynamic price policy remains intact",async()=>{
  const f=fixture();
  const fixed={...f.offer,department:"Kitchen",pricingMode:"FIXED",schedulePolicy:{...f.offer.schedulePolicy,category:"MEALS"}};
  const p=prepareEnrollment({...f,offer:fixed,listing:{...f.listing,department:"Kitchen"}});
  const model=new Subscription(p.subscription);
  await model.validate();
  assert.equal(model.agreedUnitPaise,9000);
  assert.equal(model.enrollment.paymentPreference,"VERIFIED_ADVANCE");
});
test("draft data cannot be marked active, scheduled, paid or credit-bearing",async()=>{
  const p=prepareEnrollment(fixture());
  await assert.rejects(new Subscription({...p.subscription,status:"ACTIVE"}).validate());
  await assert.rejects(new Subscription({...p.subscription,nextDeliveryAt:new Date()}).validate());
  await assert.rejects(new Subscription({...p.subscription,enrollment:{...p.subscription.enrollment,estimatedProductSubtotalPaise:1}}).validate());
  const shared={subscriptionId:oid(),organizationId:p.subscription.organizationId,branchId:p.subscription.branchId,customerId:p.subscription.customerId};
  const delivery={...shared,productId:p.subscription.productId,date:"2027-01-01",slotCode:"AM",cutoffAt:new Date(p.rows[0].cutoffAt),quantity:2};
  delete delivery.customerId;
  await new Delivery(delivery).validate();
  await assert.rejects(new Delivery({...delivery,status:"SCHEDULED"}).validate());
  await assert.rejects(new Delivery({...delivery,date:"2027-02-30"}).validate());
  await new Payment({...shared,preference:"VERIFIED_ADVANCE"}).validate();
  await assert.rejects(new Payment({...shared,preference:"VERIFIED_ADVANCE",status:"PAID",amountReceivedPaise:126000}).validate());
  await assert.rejects(new Payment({...shared,preference:"VERIFIED_ADVANCE",amountReceivedPaise:1}).validate());
  const ledger={...shared,eventKey:"DRAFT_CREATED",requestedDeliveries:7};
  await new Ledger(ledger).validate();
  await assert.rejects(new Ledger({...ledger,entitlementDelta:7}).validate());
  await assert.rejects(new Ledger({...ledger,cashDeltaPaise:100}).validate());
});
test("draft persistence refuses writes without an active transaction",async()=>{
  await assert.rejects(insertPreparedDraft(prepareEnrollment(fixture()),null),/transaction/);
});
test("unique draft, occurrence, payment and ledger identity indexes declared",()=>{
  for(const [m,name] of [[Subscription,"unique_subscription_draft_request"],[Delivery,"unique_subscription_delivery_date"],
    [Payment,"unique_subscription_draft_payment"],[Ledger,"unique_subscription_ledger_event"]]){
    assert.ok(m.schema.indexes().some(([,o])=>o.name===name&&o.unique===true));
  }
});
// Requires an isolated local replica set (same convention as existing commerce integration tests).
const uri=process.env.COMMERCE_TEST_URI;
test("atomic draft persistence, duplicate replay, ownership separation and rollback",{skip:!uri},async t=>{
  assert.match(uri,/^mongodb:\/\/127\.0\.0\.1:\d+\/?(?:\?replicaSet=[a-zA-Z0-9_-]+)?$/);
  const {persistDraft,assertDraftIndexes}=require("../utils/subscriptionDraftPersistence");
  const dbName="subscription_enrollment_test_"+oid();
  await mongoose.connect(uri,{dbName});
  t.after(async()=>{try{if(mongoose.connection.name===dbName)await mongoose.connection.dropDatabase();}finally{await mongoose.disconnect();}});
  await Promise.all([Subscription,Delivery,Payment,Ledger].map(model=>model.init()));
  await assertDraftIndexes();
  const f=fixture();
  const prepare=(request)=>prepareEnrollment({...f,input:request});
  const results=await Promise.all([persistDraft({customerId:f.customerId,input:f.input,prepare}),persistDraft({customerId:f.customerId,input:f.input,prepare})]);
  assert.equal(results[0].draft._id,results[1].draft._id);
  assert.ok(results.some(result=>result.replayed));
  assert.equal(await Subscription.countDocuments(),1);
  assert.equal(await Delivery.countDocuments(),7);
  assert.equal(await Payment.countDocuments(),1);
  assert.equal(await Ledger.countDocuments(),1);
  assert.equal((await Payment.findOne().lean()).amountReceivedPaise,0);
  assert.equal((await Ledger.findOne().lean()).entitlementDelta,0);
  assert.equal(await Subscription.countDocuments({customerId:oid()}),0);
  await assert.rejects(persistDraft({customerId:f.customerId,input:{...f.input,quantity:3},prepare}),/identity already used/);

  // The bad delivery date fails after subscription insertion; every write must roll back.
  const next=fixture();
  await assert.rejects(persistDraft({customerId:next.customerId,input:next.input,prepare:request=>{
    const prepared=prepareEnrollment({...next,input:request});
    prepared.rows[0]={...prepared.rows[0],date:"2027-02-30"};
    return prepared;
  }}));
  assert.equal(await Subscription.countDocuments(),1);
  assert.equal(await Delivery.countDocuments(),7);
  assert.equal(await Payment.countDocuments(),1);
  assert.equal(await Ledger.countDocuments(),1);
  await assert.rejects(Ledger.updateOne({eventKey:"DRAFT_CREATED"},{$set:{cashDeltaPaise:1}}),/append-only/);
  await assert.rejects(Ledger.deleteMany({}),/append-only/);
});
