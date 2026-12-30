"use strict";
const mongoose=require("mongoose");
const {Schema}=mongoose;
const ref=(model,required=true)=>({type:Schema.Types.ObjectId,...(model?{ref:model}:{}),required,immutable:true,...(!required?{default:null}:{})});
const integer=(min,max=Number.MAX_SAFE_INTEGER)=>({type:Number,required:true,min,max,validate:Number.isSafeInteger,immutable:true});
const str=(maxLength,required=true)=>({type:String,required,maxLength,immutable:true});
const clock=()=>({type:String,required:true,match:/^([01]\d|2[0-3]):[0-5]\d$/,immutable:true});
const nested=fields=>new Schema(fields,{_id:false,versionKey:false,strict:"throw"});
const slotSchema=nested({code:{type:String,required:true,match:/^[A-Z][A-Z0-9_]{0,23}$/,immutable:true},
  label:str(60),start:clock(),end:clock(),cutoffDaysBefore:integer(0,1),cutoffTime:clock()});
const addressSchema=nested({houseNo:str(250),floor:str(250,false),area:str(250),landmark:str(250,false),
  city:str(250),state:str(250),pincode:{type:String,required:true,match:/^\d{6}$/,immutable:true},
  latitude:{type:Number,required:true,min:-90,max:90,immutable:true},longitude:{type:Number,required:true,min:-180,max:180,immutable:true}});
const enrollmentSchema=nested({
  requestId:{type:String,required:true,match:/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/,immutable:true},
  requestHash:{type:String,required:true,match:/^[a-f0-9]{64}$/,immutable:true},
  offerId:ref("SubscriptionOffer"),offerVersion:integer(0),storePriceId:ref("StorePrice"),
  packId:ref(null,false),variantId:ref(null,false),addressId:ref(null),
  address:{type:addressSchema,required:true,immutable:true},
  category:{type:String,enum:["DAIRY","PRODUCE","MEALS"],required:true,immutable:true},
  requestedDeliveries:integer(1,365),slot:{type:slotSchema,required:true,immutable:true},
  allowSkip:{type:Boolean,required:true,immutable:true},allowPause:{type:Boolean,required:true,immutable:true},maxPauseDays:integer(1,90),
  paymentPreference:{type:String,enum:["COD_PER_DELIVERY","VERIFIED_ADVANCE"],required:true,immutable:true},
  productName:str(200),regularUnitPaise:integer(1),quotedUnitPaise:integer(1),
  productSubtotalPaise:integer(1),estimatedProductSubtotalPaise:integer(1),quotedAt:{type:Date,required:true,immutable:true}
});
module.exports={ref,integer,str,slotSchema,enrollmentSchema};
