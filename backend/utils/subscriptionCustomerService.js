"use strict";
const SubscriptionOffer=require("../models/SubscriptionOffer");
const User=require("../models/User");
const {resolveSubscriptionListing}=require("./subscriptionListingContext");
const {assertPublishedOffer,prepareEnrollment,addressSnapshot}=require("./subscriptionEnrollment");
const {persistDraft}=require("./subscriptionDraftPersistence");
const commerce=require("../config/commerce");
const marketplace=require("../config/marketplace");
const {calculateDistance}=require("../config/delivery");
const vendorAvailability=require("../config/vendorAvailability");

const requireAvailable=(ok,message,status=409)=>{if(!ok)throw Object.assign(new Error(message),{status});};

async function prepareCustomerDraft(customerId,request,session) {
  // Loading the draft offer by ID never returns its pricing or identity to the caller.
  const offer=await SubscriptionOffer.findById(request.offerId).session(session).lean();
  assertPublishedOffer(offer);
  const customer=await User.findOne({_id:customerId,role:"customer",isActive:true}).select("addresses").session(session).lean();
  requireAvailable(customer,"Customer account unavailable.",401);
  const address=customer.addresses.find(a=>String(a._id)===request.addressId);
  requireAvailable(address,"Select your saved delivery address.",404);
  const point=addressSnapshot(address);
  const shop=await commerce.store(session,String(offer.branchId));
  requireAvailable(shop.branch && String(shop.branch.organizationId)===String(offer.organizationId),"Store unavailable.");
  requireAvailable(shop.branch.marketplaceEnabled===true && vendorAvailability(shop.branch),"Store unavailable.");
  if(shop.branch.branchType==="PARTNER"){
    const published=await marketplace.published(session);
    requireAvailable(published.some(b=>String(b._id)===String(offer.branchId)),"Partner unavailable.");
  }
  const settings=await commerce.delivery(shop,session);
  const distance=calculateDistance(settings.hubLatitude,settings.hubLongitude,point.latitude,point.longitude);
  requireAvailable(settings.isDeliveryActive===true&&Number.isFinite(distance)&&distance<=settings.deliveryRadiusKm,"Delivery unavailable at this address.");
  const listing=await resolveSubscriptionListing({branchId:String(offer.branchId),priceId:String(offer.storePriceId),
    pack:offer.packId?String(offer.packId):"standard"},session);
  return prepareEnrollment({customerId,offer,listing,address,input:request});
}
function createCustomerDraft(customerId,input){
  // Separate release switch; PUBLISHED is not yet an allowed offer status.
  requireAvailable(process.env.DAILY_PLUS_DRAFT_ENROLLMENT_ENABLED==="true","DAILY+ enrolment is not open yet.");
  return persistDraft({customerId,input,prepare:(request,session)=>prepareCustomerDraft(customerId,request,session)});
}
module.exports={createCustomerDraft};
