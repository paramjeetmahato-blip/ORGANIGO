"use strict";
const mongoose=require("mongoose");
const {ref,integer}=require("./subscriptionDraftSchemas");
const schema=new mongoose.Schema({
  subscriptionId:ref("Subscription"),organizationId:ref("Organization"),branchId:ref("Branch"),
  productId:ref("Product"),packId:ref(null,false),variantId:ref(null,false),
  date:{type:String,required:true,immutable:true,validate:v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&
    Number.isFinite(Date.parse(v+"T00:00:00.000Z"))&&new Date(v+"T00:00:00.000Z").toISOString().slice(0,10)===v},
  slotCode:{type:String,required:true,match:/^[A-Z][A-Z0-9_]{0,23}$/,immutable:true},
  cutoffAt:{type:Date,required:true,immutable:true},quantity:integer(1,100),
  // A draft is not a fulfilment occurrence. Only a later approved activation service may schedule.
  status:{type:String,enum:["DRAFT"],default:"DRAFT",required:true,immutable:true}
},{timestamps:true,strict:"throw"});
schema.index({subscriptionId:1,date:1},{unique:true,name:"unique_subscription_delivery_date"});
schema.index({organizationId:1,branchId:1,date:1,status:1});
module.exports=mongoose.models.SubscriptionDelivery||mongoose.model("SubscriptionDelivery",schema);
