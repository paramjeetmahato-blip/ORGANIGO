"use strict";
const mongoose=require("mongoose");
const Subscription=require("../models/Subscription");
const Delivery=require("../models/SubscriptionDelivery");
const Payment=require("../models/SubscriptionPayment");
const Ledger=require("../models/SubscriptionLedger");
const {normalizeDraftRequest,fingerprint}=require("./subscriptionEnrollment");
const conflict=message=>Object.assign(new Error(message),{status:409});

function publicDraft(row) {
  const e=row.enrollment;
  if(row.status!=="DRAFT"||!e)throw Error("Expected subscription draft.");
  return {_id:String(row._id),status:row.status,offerId:String(e.offerId),productName:e.productName,category:e.category,
    quantity:row.quantity,frequency:row.frequency,deliveryDays:row.deliveryDays,
    startDate:row.startDate?.toISOString?.().slice(0,10),estimatedCompletionDate:row.endDate?.toISOString?.().slice(0,10),
    slot:{code:e.slot.code,label:e.slot.label,start:e.slot.start,end:e.slot.end},requestedDeliveries:e.requestedDeliveries,
    paymentPreference:e.paymentPreference,paymentStatus:"UNPAID",paidEntitlements:0,quote:{
      regularUnitPaise:e.regularUnitPaise,quotedUnitPaise:e.quotedUnitPaise,productSubtotalPaise:e.productSubtotalPaise,
      estimatedProductSubtotalPaise:e.estimatedProductSubtotalPaise,currency:"INR",quotedAt:e.quotedAt,
      finalPayable:false
    },activationAvailable:false};
}

async function existingRequest(customerId,request,session=null) {
  const row=await Subscription.findOne({customerId,"enrollment.requestId":request.requestId}).session(session).lean();
  if(row&&row.enrollment.requestHash!==fingerprint(request))throw conflict("Request identity already used for different subscription terms.");
  return row;
}
async function assertDraftIndexes() {
  const definitions=[
    [Subscription,"unique_subscription_draft_request",{customerId:1,"enrollment.requestId":1}],
    [Delivery,"unique_subscription_delivery_date",{subscriptionId:1,date:1}],
    [Payment,"unique_subscription_draft_payment",{subscriptionId:1}],
    [Ledger,"unique_subscription_ledger_event",{subscriptionId:1,eventKey:1}]
  ];
  // Fail closed when an index is not ready, rather than risking duplicate financial/scheduling identities.
  for(const [model,name,key] of definitions) {
    const found=(await model.collection.indexes()).find(i=>i.name===name);
    if(!found?.unique||JSON.stringify(found.key)!==JSON.stringify(key)||
      (model===Subscription&&found.partialFilterExpression?.["enrollment.requestId"]?.$type!=="string")){
      throw Object.assign(new Error("Subscription storage setup is not ready."),{status:503});
    }
  }
}

// Internal primitive: input MUST be prepared from server-validated offer and address, never accepted from HTTP.
// All writes are within the caller-owned transaction; draft rows have no order link, stock or payable balance.
async function insertPreparedDraft(prepared,session) {
  if(!session?.inTransaction())throw Error("Subscription draft requires a transaction.");
  const {subscription,rows}=prepared;
  const e=subscription.enrollment;
  if(subscription.status!=="DRAFT"||subscription.nextDeliveryAt!==null||!Array.isArray(rows)||
    rows.length!==e.requestedDeliveries||rows.some(r=>r.status!=="SCHEDULED"||r.slotCode!==e.slot.code)||
    new Set(rows.map(r=>r.date)).size!==rows.length||rows.at(-1).date!==subscription.endDate.toISOString().slice(0,10)) throw Error("Invalid prepared draft.");
  const [saved]=await Subscription.create([subscription],{session});
  const shared={subscriptionId:saved._id,organizationId:saved.organizationId,branchId:saved.branchId};
  await Delivery.insertMany(rows.map(row=>({...shared,productId:saved.productId,packId:e.packId,variantId:e.variantId,
    quantity:saved.quantity,date:row.date,slotCode:row.slotCode,cutoffAt:new Date(row.cutoffAt),status:"DRAFT"})),{session,ordered:true});
  await Payment.create([{...shared,customerId:saved.customerId,preference:e.paymentPreference,status:"UNPAID",amountReceivedPaise:0}],{session});
  await Ledger.create([{...shared,customerId:saved.customerId,eventKey:"DRAFT_CREATED",requestedDeliveries:e.requestedDeliveries,
    entitlementDelta:0,cashDeltaPaise:0}],{session});
  return saved.toObject();
}

// Customer actor is supplied by the existing authenticated route, never by the request body.
// The prepare callback is internal server code, not an injectable API field.
async function persistDraft({customerId,input,prepare}) {
  const request=normalizeDraftRequest(input);
  const earlier=await existingRequest(customerId,request);
  if(earlier)return {draft:publicDraft(earlier),replayed:true};
  try {
    return await mongoose.connection.transaction(async session=>{
      const replay=await existingRequest(customerId,request,session);
      if(replay)return {draft:publicDraft(replay),replayed:true};
      const prepared=await prepare(request,session);
      if(String(prepared.subscription.customerId)!==String(customerId)||
        prepared.subscription.enrollment.requestHash!==fingerprint(request)||
        prepared.subscription.enrollment.requestId!==request.requestId)throw Error("Prepared draft identity mismatch.");
      await assertDraftIndexes();
      const saved=await insertPreparedDraft(prepared,session);
      return {draft:publicDraft(saved),replayed:false};
    });
  }catch(error){
    if(error.code===11000){
      const won=await existingRequest(customerId,request);
      if(won)return {draft:publicDraft(won),replayed:true};
    }
    throw error;
  }
}

module.exports={publicDraft,persistDraft,insertPreparedDraft,assertDraftIndexes,existingRequest};
