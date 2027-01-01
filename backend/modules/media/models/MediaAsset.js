"use strict";
const mongoose=require("mongoose");
const {FOLDERS}=require("../validators/image");
const event=new mongoose.Schema({
  action:{type:String,enum:["UPLOADED","ARCHIVED","RESTORED"],required:true},
  actor:{type:mongoose.Schema.Types.ObjectId,required:true},at:{type:Date,required:true}
},{_id:false});
const schema=new mongoose.Schema({
  namespace:{type:String,enum:["testing","production"],required:true,immutable:true},
  scope:{type:String,enum:["GLOBAL"],default:"GLOBAL",immutable:true},
  folder:{type:String,enum:FOLDERS,required:true,immutable:true},
  sha256:{type:String,required:true,match:/^[a-f0-9]{64}$/,immutable:true},
  publicId:{type:String,required:true,immutable:true},
  cloudName:{type:String,required:true,match:/^[a-zA-Z0-9_-]{1,100}$/,immutable:true},
  secureUrl:{type:String,default:null},
  originalFilename:{type:String,required:true,maxlength:180,immutable:true},
  alt:{type:String,maxlength:250,default:""},
  format:{type:String,enum:["jpg","png","webp"],required:true},
  bytes:{type:Number,required:true,min:1,max:5242880},
  width:{type:Number,required:true,min:1,max:12000},
  height:{type:Number,required:true,min:1,max:12000},
  state:{type:String,enum:["PENDING","READY"],default:"PENDING"},
  archived:{type:Boolean,default:false},
  uploadedBy:{type:mongoose.Schema.Types.ObjectId,required:true,immutable:true},
  history:{type:[event],default:[],select:false}
},{timestamps:true,strict:"throw"});
schema.index({namespace:1,sha256:1},{unique:true});
schema.index({namespace:1,state:1,archived:1,folder:1,createdAt:-1,_id:-1});
schema.index({publicId:1},{unique:true});
module.exports=mongoose.models.MediaAsset||mongoose.model("MediaAsset",schema);
