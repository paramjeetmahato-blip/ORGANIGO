"use strict";
const mongoose=require("mongoose");
const key={type:mongoose.Schema.Types.ObjectId,required:true,immutable:true};
const quantity={type:Number,required:true,min:1,validate:Number.isSafeInteger};
const schema=new mongoose.Schema({_id:key,organizationId:key,branchId:key,productId:key,unit:{type:String,required:true,enum:["GRAM","MILLILITRE","PIECE"],immutable:true},
 quantity:{...quantity,min:0},totalPaise:{...quantity,min:0},receiptCount:quantity,returnCount:{type:Number,min:0,validate:Number.isSafeInteger}},{collection:"inventorycostpositions",strict:"throw"});
schema.index({organizationId:1,branchId:1});
module.exports=mongoose.models.InventoryCostPosition||mongoose.model("InventoryCostPosition",schema);
