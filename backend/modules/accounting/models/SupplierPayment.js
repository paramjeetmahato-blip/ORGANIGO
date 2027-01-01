"use strict";
const mongoose=require("mongoose");
const key={type:mongoose.Schema.Types.ObjectId,required:true,immutable:true};
const positive={type:Number,required:true,min:1,validate:Number.isSafeInteger,immutable:true};
const allocation=new mongoose.Schema({invoiceId:key,branchId:key,invoiceNumber:{type:String,required:true,immutable:true,maxlength:80},amountPaise:positive},{_id:false,strict:"throw"});
const schema=new mongoose.Schema({organizationId:key,supplierId:key,journalId:key,postedBy:key,
 reference:{type:String,required:true,immutable:true,maxlength:80},referenceKey:{type:String,required:true,immutable:true,select:false},
 fingerprint:{type:String,required:true,immutable:true,select:false},fund:{type:String,enum:["1000","1010"],required:true,immutable:true},
 totalPaise:positive,postedAt:{type:Date,required:true,immutable:true},voucherNumber:{type:String,required:true,immutable:true},
 allocations:{type:[allocation],required:true,immutable:true}
},{collection:"supplierpayments",strict:"throw"});
schema.index({organizationId:1,referenceKey:1},{unique:true});
schema.index({organizationId:1,journalId:1},{unique:true});
schema.index({organizationId:1,supplierId:1,_id:1});
schema.index({organizationId:1,"allocations.invoiceId":1});
schema.pre("validate",function(){
 const rows=this.allocations||[];
 if(!rows.length||rows.length>50||new Set(rows.map(l=>String(l.invoiceId))).size!==rows.length||
 rows.some(l=>!Number.isSafeInteger(l.amountPaise)||l.amountPaise<=0)||
 rows.reduce((sum,l)=>sum+BigInt(l.amountPaise),0n)!==BigInt(this.totalPaise))throw Error("Invalid supplier payment allocations.");
});
for(const event of ["updateOne","updateMany","findOneAndUpdate","replaceOne","findOneAndReplace","deleteOne","deleteMany","findOneAndDelete"])schema.pre(event,function(){throw Error("Posted supplier payment is immutable.");});
schema.pre("save",function(){if(!this.isNew)throw Error("Posted supplier payment is immutable.");});
module.exports=mongoose.models.SupplierPayment||mongoose.model("SupplierPayment",schema);
