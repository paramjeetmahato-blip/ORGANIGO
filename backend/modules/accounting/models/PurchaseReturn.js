"use strict";
const mongoose=require("mongoose");
const key={type:mongoose.Schema.Types.ObjectId,required:true,immutable:true};
const positive={type:Number,required:true,min:1,validate:Number.isSafeInteger,immutable:true};
const nonnegative={...positive,min:0};
const line=new mongoose.Schema({inventoryId:key,productId:key,unit:{type:String,required:true,enum:["GRAM","MILLILITRE","PIECE"],immutable:true},
 quantity:positive,amountPaise:positive,previousQuantity:positive,newQuantity:nonnegative,previousCostPaise:positive,newCostPaise:nonnegative},{_id:false,strict:"throw"});
const schema=new mongoose.Schema({_id:key,organizationId:key,supplierId:key,branchId:key,invoiceId:key,journalId:key,postedBy:key,
 invoiceNumber:{type:String,required:true,immutable:true,maxlength:80},noteNumber:{type:String,required:true,immutable:true,maxlength:80},
 numberKey:{type:String,required:true,immutable:true,select:false},fingerprint:{type:String,required:true,immutable:true,select:false},
 totalPaise:positive,postedAt:{type:Date,required:true,immutable:true},voucherNumber:{type:String,required:true,immutable:true},
 lines:{type:[line],required:true,immutable:true}
},{collection:"purchasereturns",strict:"throw"});
schema.index({organizationId:1,supplierId:1,numberKey:1},{unique:true});
schema.index({organizationId:1,journalId:1},{unique:true});
schema.index({organizationId:1,invoiceId:1});
schema.index({organizationId:1,supplierId:1,_id:1});
schema.pre("validate",function(){
 const lines=this.lines||[];
 if(!lines.length||lines.length>50||new Set(lines.map(l=>String(l.inventoryId))).size!==lines.length||
 lines.some(l=>l.previousQuantity-l.newQuantity!==l.quantity||l.previousCostPaise-l.newCostPaise!==l.amountPaise||
  (l.newQuantity===0)!==(l.newCostPaise===0))||
 lines.reduce((n,l)=>n+BigInt(l.amountPaise),0n)!==BigInt(this.totalPaise))throw Error("Invalid purchase return balances.");
});
for(const event of ["updateOne","updateMany","findOneAndUpdate","replaceOne","findOneAndReplace","deleteOne","deleteMany","findOneAndDelete"])schema.pre(event,function(){throw Error("Posted purchase return is immutable.");});
schema.pre("save",function(){if(!this.isNew)throw Error("Posted purchase return is immutable.");});
module.exports=mongoose.models.PurchaseReturn||mongoose.model("PurchaseReturn",schema);
