const router = require("express").Router();
const mongoose = require("mongoose");
const {rateLimit} = require("express-rate-limit");
const {protect,authorize} = require("../middleware/auth");
const {recordSecurityEvent} = require("../utils/securityAuditService");
const User = require("../models/User");
const Order = require("../models/Order");
const Session = require("../models/CustomerSession");

router.use((req,res,next)=>{res.set("Cache-Control","private, no-store");next();},
  protect,authorize("superadmin"),rateLimit({
    windowMs:60000,limit:80,keyGenerator:req=>"customers:"+req.user.userId
  }));
const valid = value => typeof value==="string" && /^[a-f0-9]{24}$/i.test(value);
const fail = res => res.status(400).json({message:"Invalid customer request."});
const unavailable = res => res.status(503).json({message:"Customer service unavailable. Please retry."});

router.get("/",async(req,res)=>{
  const {q="",status="",before}=req.query;
  if(typeof q!=="string" || q.length>60 || !["","active","blocked"].includes(status) ||
    (before!==undefined && !valid(before))) return fail(res);
  const filter={role:"customer"};
  if(status) filter.isActive=status==="active";
  if(before) filter._id={$lt:before};
  const term=q.trim();
  if(term) {
    const literal=term.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
    filter.$or=[{name:new RegExp(literal,"i")}];
    if(/^\d{4,13}$/.test(term)) filter.$or.push({phone:new RegExp(term+"$")});
  }
  try {
    const rows=await User.find(filter).select("name phone createdAt isActive").sort({_id:-1}).limit(21).maxTimeMS(4000).lean();
    const customers=rows.slice(0,20).map(row=>({id:row._id,name:row.name,
      last4:row.phone?.slice(-4),joined:row.createdAt,active:row.isActive===true}));
    res.json({customers,next:rows.length>20?customers.at(-1).id:null});
  } catch {unavailable(res);}
});

router.get("/:id/orders",async(req,res)=>{
  if(!valid(req.params.id)) return fail(res);
  try {
    const customer=await User.exists({_id:req.params.id,role:"customer"});
    if(!customer) return res.status(404).json({message:"Customer not found."});
    const orders=await Order.find({userId:customer._id}).select("orderId createdAt store.name total status paymentStatus -_id")
      .sort({createdAt:-1}).limit(20).lean();
    res.json({orders});
  } catch {unavailable(res);}
});

router.patch("/:id/status",async(req,res)=>{
  const active=req.body?.active;
  if(!valid(req.params.id)||typeof active!=="boolean") return fail(res);
  try {
    await mongoose.connection.transaction(async session=>{
      const customer=await User.findOneAndUpdate({_id:req.params.id,role:"customer",isActive:!active},
        {$set:{isActive:active,...(!active?{otpHash:null,otpPurpose:null,otpExpiresAt:null}:{})}},
        {session,returnDocument:"after",runValidators:true}).select("_id");
      if(!customer) throw Object.assign(new Error(),{stale:true});
      if(!active) await Session.updateMany({userId:customer._id,revokedAt:null},{$set:{revokedAt:new Date()}},{session});
      await recordSecurityEvent({actorId:req.user.userId,actorRole:"superadmin",targetId:customer._id,
        event:active?"CUSTOMER_UNBLOCKED":"CUSTOMER_BLOCKED",outcome:"SUCCESS",severity:"WARNING"},req,session);
    });
    res.json({active});
  } catch(error) {
    if(error.stale) return res.status(409).json({message:"Account changed or missing. Refresh the list."});
    unavailable(res);
  }
});
module.exports=router;
