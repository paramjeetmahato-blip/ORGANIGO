const router = require("express").Router();
const mongoose = require("mongoose");
const {rateLimit} = require("express-rate-limit");
const {protect,authorize} = require("../middleware/auth");
const {getAuthorizedStores} = require("../middleware/storeAccess");
const Order = require("../models/Order");
const ref = {type:mongoose.Schema.Types.ObjectId,required:true};
const schema = new mongoose.Schema({
  order:{...ref,unique:true},customer:ref,branchId:ref,organizationId:ref,
  reference:String,store:String,waiting:Boolean,
  state:{type:String,enum:["open","assigned","escalated","resolved"]},
  agent:mongoose.Schema.Types.ObjectId,
  messages:[{sender:String,actor:ref,text:String,at:Date}]
},{timestamps:true});
schema.index({branchId:1,state:1,updatedAt:-1});
const Ticket = mongoose.model("OrderSupport",schema);
const valid = id=>/^[a-f0-9]{24}$/i.test(id);
router.use(protect,authorize("customer","admin","superadmin"),(req,res,next)=>{
  res.set("Cache-Control","private, no-store");
  next();
});
const limit=rateLimit({windowMs:60000,limit:20,keyGenerator:req=>String(req.user.userId)});
router.get("/orders",authorize("customer"),async(req,res)=>{
  const orders=await Order.find({userId:req.user.userId,"store.branchId":{$ne:null},"store.organizationId":{$ne:null}})
    .select("orderId store.name createdAt").sort({createdAt:-1}).limit(50).lean();
  res.json({orders});
});
router.use(async(req,res,next)=>{
  const {role,userId}=req.user;
  if(role==="admin"){
    const stores=await getAuthorizedStores(req.user,"MANAGE_SUPPORT");
    if(!stores.length)return res.sendStatus(403);
    req.scope={$or:stores.map(s=>({branchId:s._id,organizationId:s.organizationId}))};
  }else req.scope=role==="customer"?{customer:userId}:{};
  next();
});
router.get("/inbox",authorize("admin","superadmin"),async(req,res)=>{
  const {state="",page="0"}=req.query;
  if(!["","open","assigned","escalated","resolved","mine"].includes(state)||!/^\d{1,4}$/.test(page))return res.sendStatus(400);
  const filter={...req.scope};
  if(req.query.branch){
    if(typeof req.query.branch!=="string"||!valid(req.query.branch))return res.sendStatus(400);
    filter.branchId=req.query.branch;
  }
  if(state==="mine")filter.agent=req.user.userId;
  else if(state)filter.state=state;
  const rows=await Ticket.find(filter).select("reference store state waiting updatedAt")
    .sort({waiting:-1,updatedAt:-1,_id:1}).skip(Number(page)*30).limit(31).lean();
  res.json({rows:rows.slice(0,30),more:rows.length>30});
});
router.use("/:id",async(req,res,next)=>{
  if(!valid(req.params.id))return res.sendStatus(400);
  if(req.user.role==="customer"){
    const order=await Order.findOne({_id:req.params.id,userId:req.user.userId}).select("orderId store").lean();
    if(!order?.store?.branchId||!order.store.organizationId)return res.sendStatus(404);
    req.scope={...req.scope,order:order._id,branchId:order.store.branchId,organizationId:order.store.organizationId};
    req.details={reference:order.orderId,store:order.store.name};
  }else req.scope._id=req.params.id;
  next();
});
function view(req,ticket){
  return {messages:ticket?.messages.map(({text,sender,at,_id})=>({text,sender,at,_id}))||[],
    waiting:!!ticket?.waiting,state:ticket?.state,reference:ticket?.reference,
    mine:req.user.role!=="customer" && String(ticket?.agent)===String(req.user.userId)};
}
router.get("/:id",async(req,res)=>{
  const ticket=await Ticket.findOne(req.scope).lean();
  if(!ticket&&req.user.role!=="customer")return res.sendStatus(404);
  res.json(view(req,ticket));
});
router.post("/:id",limit,async(req,res)=>{
  const {userId,role}=req.user;
  const customer=role==="customer";
  const {action="reply",text}=req.body||{};
  const filter={...req.scope};
  const update={};
  if(action==="claim"&&!customer){
    if(role==="admin")filter.state="open";
    else filter.state={$ne:"resolved"};
    update.$set={agent:userId,state:"assigned"};
  }else if(["resolve","escalate","release"].includes(action)&&!customer){
    filter.agent=userId;
    filter.state="assigned";
    update.$set={agent:null,state:{resolve:"resolved",escalate:"escalated",release:"open"}[action],waiting:action!=="resolve"};
  }else if(action==="reply"&&typeof text==="string"&&text.trim()&&text.length<=600){
    if(customer){
      update.$setOnInsert={...req.details,state:"open"};
    }else{
      filter.agent=userId;
      filter.state="assigned";
    }
    update.$set={waiting:customer};
    update.$push={messages:{$each:[{actor:userId,sender:role,text:text.trim(),at:new Date()}],$slice:-100}};
  }else return res.sendStatus(400);
  let ticket;
  if(customer){
    // Reopen closed tickets atomically without disturbing an active assignment.
    ticket=await Ticket.findOneAndUpdate({...filter,state:"resolved"},
      {$set:{state:"open",waiting:true},$push:update.$push},{returnDocument:"after"}).lean();
    if(!ticket)filter.state={$ne:"resolved"};
  }
  if(!ticket)ticket=await Ticket.findOneAndUpdate(filter,update,{upsert:customer,returnDocument:"after"}).lean();
  if(!ticket)return res.sendStatus(409);
  res.json(view(req,ticket));
});
router.use((err,req,res,next)=>{
  if(res.headersSent)return next(err);
  res.sendStatus(err.code===11000?409:503);
});
module.exports=router;