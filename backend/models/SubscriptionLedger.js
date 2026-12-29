"use strict";
const mongoose=require("mongoose");
const {ref,integer}=require("./subscriptionDraftSchemas");
const schema=new mongoose.Schema({
  subscriptionId:ref("Subscription"),customerId:ref("User"),organizationId:ref("Organization"),branchId:ref("Branch"),
  eventKey:{type:String,enum:["DRAFT_CREATED"],required:true,immutable:true},
  requestedDeliveries:integer(1,365),
  entitlementDelta:{type:Number,enum:[0],default:0,required:true,immutable:true},
  cashDeltaPaise:{type:Number,enum:[0],default:0,required:true,immutable:true},
  currency:{type:String,enum:["INR"],default:"INR",immutable:true}
},{timestamps:{createdAt:true,updatedAt:false},strict:"throw"});
schema.index({subscriptionId:1,eventKey:1},{unique:true,name:"unique_subscription_ledger_event"});
schema.index({organizationId:1,branchId:1,createdAt:1});
// Protect application-level history. Database permissions/backup policies are also required for live accounting.
schema.pre("save",function(){if(!this.isNew)throw Error("Ledger entries are append-only.");});
for(const method of ["updateOne","updateMany","findOneAndUpdate","findOneAndReplace","replaceOne","deleteOne","deleteMany","findOneAndDelete"]){
  schema.pre(method,{query:true,document:false},function(){throw Error("Ledger entries are append-only.");});
}
schema.pre("deleteOne",{document:true,query:false},function(){throw Error("Ledger entries are append-only.");});
schema.pre("bulkWrite",function(){throw Error("Ledger entries are append-only.");});
module.exports=mongoose.models.SubscriptionLedger||mongoose.model("SubscriptionLedger",schema);
