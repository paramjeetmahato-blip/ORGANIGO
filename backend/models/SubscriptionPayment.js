"use strict";
const mongoose=require("mongoose");
const {ref}=require("./subscriptionDraftSchemas");
const schema=new mongoose.Schema({
  subscriptionId:ref("Subscription"),customerId:ref("User"),organizationId:ref("Organization"),branchId:ref("Branch"),
  preference:{type:String,enum:["COD_PER_DELIVERY","VERIFIED_ADVANCE"],required:true,immutable:true},
  status:{type:String,enum:["UNPAID"],default:"UNPAID",required:true,immutable:true},
  currency:{type:String,enum:["INR"],default:"INR",immutable:true},
  // No amount payable or deposit can be inferred from a product-only estimate.
  amountReceivedPaise:{type:Number,enum:[0],default:0,required:true,immutable:true}
},{timestamps:true,strict:"throw"});
schema.index({subscriptionId:1},{unique:true,name:"unique_subscription_draft_payment"});
schema.index({organizationId:1,branchId:1,status:1});
module.exports=mongoose.models.SubscriptionPayment||mongoose.model("SubscriptionPayment",schema);
