const mongoose=require("mongoose");
const id=mongoose.Schema.Types.ObjectId;
const model=(name,fields,indexes=[])=>{
  const schema=new mongoose.Schema(fields,{timestamps:true,strict:"throw"});
  for(const [keys,options] of indexes)schema.index(keys,options);
  return mongoose.models[name]||mongoose.model(name,schema);
};
const topics=["orders","subscriptions","offers","products","canteen"];
const preferences=Object.fromEntries(topics.map(k=>[k,{type:Boolean,default:false}]));
const Device=model("PushDevice",{
  installation:{type:String,required:true,unique:true},tokenHash:{type:String,required:true,unique:true},
  secret:{type:String,required:true,select:false},customer:id,active:Boolean,boundAt:Date,expires:Date,
  marker:String,guestProducts:Boolean
},[[{customer:1,active:1}], [{expires:1},{expireAfterSeconds:0}]]);
const Preference=model("PushPreference",{customer:{type:id,unique:true,required:true},...preferences});
const Campaign=model("PushCampaign",{
  author:{type:id,required:true},scope:String,branch:id,organization:id,city:String,
  audience:String,customer:id,topic:String,title:String,message:String,url:String,image:String,
  requestId:String,due:Date,state:String,reason:String,finished:Date,started:Date,
  audit:[{action:String,actor:id,at:Date}]
},[[{author:1,requestId:1},{unique:true}],[{state:1,due:1}],[{branch:1,createdAt:-1}]]);
const Attempt=model("PushAttempt",{
  device:id,eventKey:String,campaign:id,status:String,reason:String
},[[{device:1,eventKey:1},{unique:true}],[{campaign:1,status:1}],[{createdAt:1},{expireAfterSeconds:7776000}]]);
module.exports={Device,Preference,Campaign,Attempt,topics};
