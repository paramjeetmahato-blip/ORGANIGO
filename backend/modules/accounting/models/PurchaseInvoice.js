"use strict";
const mongoose=require("mongoose");
const key={type:mongoose.Schema.Types.ObjectId,required:true,immutable:true};
const positive={type:Number,required:true,min:1,validate:Number.isSafeInteger,immutable:true};
const nonnegative={...positive,min:0};
const line=new mongoose.Schema({inventoryId:key,productId:key,quantity:positive,unit:{type:String,enum:["GRAM","MILLILITRE","PIECE"],required:true,immutable:true},amountPaise:positive,previousQuantity:nonnegative,newQuantity:positive,previousCostPaise:nonnegative,newCostPaise:positive},{_id:false,strict:"throw"});
const schema=new mongoose.Schema({_id:key,organizationId:key,supplierId:key,branchId:key,journalId:key,postedBy:key,
 invoiceNumber:{type:String,required:true,immutable:true,maxlength:80},numberKey:{type:String,required:true,immutable:true,select:false},
 invoiceDate:{type:String,required:true,immutable:true},postedAt:{type:Date,required:true,immutable:true},
 totalPaise:positive,fingerprint:{type:String,required:true,immutable:true,select:false},
 voucherNumber:{type:String,required:true,immutable:true},lines:{type:[line],required:true,immutable:true}
},{collection:"purchaseinvoices",strict:"throw"});
schema.index({organizationId:1,supplierId:1,numberKey:1},{unique:true});
schema.index({organizationId:1,journalId:1},{unique:true});
schema.pre("validate",function(){
 const rows=this.lines||[];
 if(!rows.length||rows.length>50||new Set(rows.map(l=>String(l.inventoryId))).size!==rows.length||
 rows.some(l=>l.newQuantity-l.previousQuantity!==l.quantity||l.newCostPaise-l.previousCostPaise!==l.amountPaise)||
 rows.reduce((n,l)=>n+BigInt(l.amountPaise),0n)!==BigInt(this.totalPaise))throw Error("Invalid invoice totals.");
});
for(const event of ["updateOne","updateMany","findOneAndUpdate","replaceOne","findOneAndReplace","deleteOne","deleteMany","findOneAndDelete"])schema.pre(event,function(){throw Error("Posted purchase invoice is immutable.");});
module.exports=mongoose.models.PurchaseInvoice||mongoose.model("PurchaseInvoice",schema);
