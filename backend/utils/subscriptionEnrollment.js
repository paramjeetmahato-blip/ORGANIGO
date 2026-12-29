"use strict";

const crypto = require("node:crypto");
const { calculateSchedule, validateDraftPolicy } = require("./subscriptionDraftPolicy");
const { calculateSubscriptionPrice } = require("./subscriptionPricing");
const id = v => typeof v === "string" && /^[a-f0-9]{24}$/i.test(v);
const int = (v,min,max=Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(v) && v>=min && v<=max;
const check = (ok,message,status=400) => { if(!ok) throw Object.assign(new Error(message),{status}); };
const preferences = ["COD_PER_DELIVERY","VERIFIED_ADVANCE"];

function normalizeDraftRequest(input) {
  const fields=["requestId","offerId","addressId","quantity","startDate","frequency","deliveryDays","entitlement","slotCode","paymentPreference"];
  check(input && Object.getPrototypeOf(input)===Object.prototype && Object.keys(input).every(k=>fields.includes(k)),"Unsupported subscription field.");
  check(typeof input.requestId==="string" && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(input.requestId),"Invalid request identity.");
  check(id(input.offerId)&&id(input.addressId),"Invalid offer or address.");
  check(int(input.quantity,1,100)&&int(input.entitlement,1,365),"Invalid quantity or delivery count.");
  check(typeof input.startDate==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(input.startDate),"Invalid start date.");
  check(["DAILY","ALTERNATE_DAYS","WEEKLY","MONTHLY","CUSTOM_DAYS"].includes(input.frequency),"Invalid frequency.");
  const days=input.deliveryDays??[];
  check(Array.isArray(days)&&days.length<=7&&days.every(v=>int(v,0,6))&&new Set(days).size===days.length,"Invalid weekdays.");
  check((input.frequency==="CUSTOM_DAYS") === (days.length>0),"Weekdays must match frequency.");
  check(typeof input.slotCode==="string"&&/^[A-Z][A-Z0-9_]{0,23}$/.test(input.slotCode),"Invalid delivery slot.");
  check(preferences.includes(input.paymentPreference),"Unsupported payment preference.");
  return {requestId:input.requestId.toLowerCase(),offerId:input.offerId.toLowerCase(),addressId:input.addressId.toLowerCase(),
    quantity:input.quantity,startDate:input.startDate,frequency:input.frequency,deliveryDays:[...days].sort((a,b)=>a-b),
    entitlement:input.entitlement,slotCode:input.slotCode,paymentPreference:input.paymentPreference};
}
const fingerprint = normalized => crypto.createHash("sha256").update(JSON.stringify(normalized)).digest("hex");
function assertPublishedOffer(offer) {
  // Current offer schema permits only DRAFT. No customer enrollment until explicit publication is implemented.
  check(offer?.enabled===true && offer.publicationStatus==="PUBLISHED","Subscription enrolment is not open for this plan.",409);
}

function addressSnapshot(address) {
  const fields=["houseNo","floor","area","landmark","city","state","pincode"];
  const out={};
  for(const field of fields) {
    const value=String(address?.[field]||"").trim();
    check(value.length<=250,"Invalid address.");
    out[field]=value;
  }
  check(out.houseNo&&out.area&&out.city&&out.state&&/^\d{6}$/.test(out.pincode),"Select a complete saved address.");
  check(Number.isFinite(address.latitude)&&Math.abs(address.latitude)<=90&&Number.isFinite(address.longitude)&&Math.abs(address.longitude)<=180,"Select a verified delivery location.");
  return {...out,latitude:address.latitude,longitude:address.longitude};
}

function prepareEnrollment({customerId,offer,listing,address,input,now=new Date()}) {
  const request=normalizeDraftRequest(input);
  assertPublishedOffer(offer);
  check(id(String(customerId))&&String(offer._id)===request.offerId&&String(address?._id)===request.addressId,"Invalid enrollment identity.");
  // Listing is resolved on the server using existing catalog rules in a transaction.
  const f=listing.filter||{};
  for(const field of ["organizationId","branchId","productId","storePriceId","packId"]) {
    check(String(f[field]??"")===String(offer[field]??""),"Offer listing changed.",409);
  }
  check(listing.department===offer.department&&int(offer.__v,0),"Offer changed.",409);
  check(int(listing.availableQuantity,request.quantity),"Product quantity is unavailable.",409);
  const policy=validateDraftPolicy(offer.schedulePolicy,offer.department);
  check(policy,"Delivery policy unavailable.",409);
  const schedule=calculateSchedule({offer,input:{startDate:request.startDate,frequency:request.frequency,
    deliveryDays:request.deliveryDays,entitlement:request.entitlement,slotCode:request.slotCode},now});
  const price=calculateSubscriptionPrice({subscription:offer,regularPaise:listing.unitPaise,purchasePaise:listing.purchasePaise,
    quantity:request.quantity,additionalCostPaise:listing.additionalCostPaise,minimumMarginBps:listing.minimumMarginBps});
  const estimate=price.subscriptionTotal*request.entitlement;
  check(int(estimate,1),"Subscription estimate exceeds supported limits.");
  const slot=policy.slots.find(s=>s.code===request.slotCode);
  check(["FIXED","DYNAMIC"].includes(offer.pricingMode),"Invalid pricing policy.");
  return {subscription:{
    customerId,organizationId:offer.organizationId,branchId:offer.branchId,productId:offer.productId,
    department:offer.department,quantity:request.quantity,pricingMode:offer.pricingMode,
    agreedUnitPaise:offer.pricingMode==="FIXED"?price.subscriptionPaise:null,
    maximumUnitPaise:null,frequency:request.frequency,deliveryDays:request.deliveryDays,
    startDate:new Date(request.startDate+"T00:00:00.000Z"),endDate:new Date(schedule.completionDate+"T00:00:00.000Z"),
    status:"DRAFT",nextDeliveryAt:null,
    enrollment:{
      requestId:request.requestId,requestHash:fingerprint(request),offerId:offer._id,offerVersion:offer.__v,
      storePriceId:offer.storePriceId,packId:offer.packId??null,variantId:listing.variantId??null,
      addressId:request.addressId,address:addressSnapshot(address),category:policy.category,
      requestedDeliveries:request.entitlement,slot,allowSkip:offer.allowSkip===true,allowPause:offer.allowPause===true,
      maxPauseDays:policy.maxPauseDays,paymentPreference:request.paymentPreference,productName:String(listing.productName||"").slice(0,200),
      regularUnitPaise:price.regularPaise,quotedUnitPaise:price.subscriptionPaise,
      productSubtotalPaise:price.subscriptionTotal,estimatedProductSubtotalPaise:estimate,quotedAt:now
    }
  },rows:schedule.rows};
}

module.exports={normalizeDraftRequest,fingerprint,assertPublishedOffer,addressSnapshot,prepareEnrollment,preferences};
