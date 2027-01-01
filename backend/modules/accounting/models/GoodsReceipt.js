"use strict";
const mongoose=require("mongoose");
const oid=mongoose.Schema.Types.ObjectId;
const quantity={type:Number,required:true,min:1,validate:Number.isSafeInteger,immutable:true};
const balance={type:Number,required:true,min:0,validate:Number.isSafeInteger,immutable:true};
const key={type:oid,required:true,immutable:true};
const line=new mongoose.Schema({
 inventoryId:key,productId:key,name:{type:String,required:true,immutable:true},
 unit:{type:String,enum:["GRAM","MILLILITRE","PIECE"],required:true,immutable:true},
 quantity,previousStock:balance,newStock:balance,estimatedPaise:quantity
},{_id:false,strict:"throw"});
const schema=new mongoose.Schema({
 // One full physical receipt per controlled purchase draft. The draft ID is the receipt ID.
 _id:key,organizationId:key,branchId:key,supplierId:key,
 number:{type:String,required:true,immutable:true},purchaseNumber:{type:String,required:true,immutable:true},
 receivedAt:{type:Date,required:true,immutable:true},receivedBy:key,
 estimatedTotalPaise:quantity,
 lines:{type:[line],required:true,immutable:true,validate:{validator:rows=>rows.length>=1&&rows.length<=50}}
},{strict:"throw",collection:"goodsreceipts"});
schema.pre("validate",function(){
 const lines=this.lines||[];
 if(new Set(lines.map(l=>String(l.inventoryId))).size!==lines.length||
 lines.some(l=>l.newStock-l.previousStock!==l.quantity)||
 lines.reduce((sum,l)=>sum+l.estimatedPaise,0)!==this.estimatedTotalPaise)
 this.invalidate("lines","Invalid physical receipt reconciliation.");
});
schema.index({organizationId:1,receivedAt:-1});
module.exports=mongoose.models.GoodsReceipt||mongoose.model("GoodsReceipt",schema);
