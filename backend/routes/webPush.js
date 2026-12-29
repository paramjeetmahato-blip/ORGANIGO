const router=require("express").Router();
const {rateLimit}=require("express-rate-limit");
const {protect,authorize}=require("../middleware/auth");
const {Campaign,Device,Preference,Attempt,topics}=require("../models/WebPush");
const {content,seal,hash,promotionUpdate}=require("../utils/pushPolicy");
const {scopeFor,messaging}=require("../utils/pushWorker");
const guard=rateLimit({windowMs:60000,limit:30,legacyHeaders:false});
const sendLimit=rateLimit({windowMs:3600000,limit:10,keyGenerator:req=>String(req.user.userId),legacyHeaders:false});
const safe=fn=>async(req,res,next)=>{
  try{await fn(req,res,next)}catch(e){
    res.status(e.status===400?400:e.code===11000?409:503).json({message:e.status===400?"Invalid notification settings.":"Notification service unavailable or request already recorded."});
  }
};
const invalid=res=>res.status(400).json({message:"Invalid notification settings."});
router.use(guard,(req,res,next)=>{res.set("Cache-Control","no-store");next()});
router.get("/availability",safe(async(req,res)=>res.json({enabled:!!messaging(),guests:process.env.PUSH_GUESTS_ENABLED==="true"})));
const identity=req=>/^[a-f0-9]{64}$/.test(req.body?.installation||"")?hash(req.body.installation):null;
router.post("/unbind",safe(async(req,res)=>{
  const installation=identity(req);
  if(!installation||typeof req.body.marker!=="string"||req.body.marker.length!==36)return invalid(res);
  await Device.updateOne({installation,marker:req.body.marker},{$set:{active:false},$unset:{secret:1,customer:1}});
  res.json({success:true});
}));
router.post("/register",(req,res,next)=>req.headers.authorization?protect(req,res,next):next(),safe(async(req,res)=>{
  const installation=identity(req),token=req.body?.token;
  if(!installation||typeof token!=="string"||token.length<30||token.length>4096||/\s/.test(token)||req.body.consent!==true)return invalid(res);
  const customer=req.user?.userId||null;
  if(customer?req.user.role!=="customer":!(process.env.PUSH_GUESTS_ENABLED==="true"&&req.body.guestProducts===true))return res.sendStatus(403);
  if(!messaging())return res.sendStatus(503);
  const tokenHash=hash(token);
  const old=await Device.findOne({installation}).lean();
  if(req.body.refresh && (!old?.active||String(old.customer||null)!==String(customer)))return res.sendStatus(403);
  if(customer)await Preference.updateOne({customer},{$setOnInsert:{customer,orders:true}},{upsert:true});
  const data={installation,tokenHash,secret:seal(token),customer,guestProducts:!customer,active:true,expires:new Date(Date.now()+90*86400000)};
  if(!req.body.refresh||!old?.active||String(old.customer||null)!==String(customer)){data.boundAt=new Date();data.marker=require('node:crypto').randomUUID()}
  const result=await Device.updateOne(req.body.refresh?{installation,active:true,customer,marker:old.marker}:{installation},{$set:data},{upsert:!req.body.refresh});
  if(!result.matchedCount&&!result.upsertedCount)return res.sendStatus(403);
  res.json({success:true,marker:data.marker||old.marker});
}));
router.use(protect);
router.get("/preferences",authorize("customer"),safe(async(req,res)=>{
  const pref=await Preference.findOne({customer:req.user.userId}).lean();
  res.json({preferences:Object.fromEntries(topics.map(k=>[k,pref?.[k]??(k==="orders")]))});
}));
router.put("/preferences",authorize("customer"),safe(async(req,res)=>{
  if(!topics.every(k=>typeof req.body?.[k]==="boolean"))return invalid(res);
  const prefs=Object.fromEntries(topics.map(k=>[k,req.body[k]]));
  await Preference.updateOne({customer:req.user.userId},{$set:prefs},{upsert:true});
  res.json({success:true});
}));
// Existing per-topic preferences remain intact until the customer explicitly
// changes the combined promotional preference. Transactional preferences are
// never overwritten by this route, including concurrent account updates.
router.patch("/preferences/promotions",authorize("customer"),safe(async(req,res)=>{
  const prefs=promotionUpdate(req.body);
  await Preference.updateOne({customer:req.user.userId},{$set:prefs,$setOnInsert:{orders:true,subscriptions:false}},{upsert:true});
  res.json({success:true,promotions:prefs});
}));
router.use(authorize("admin","superadmin"));
router.use(safe(async(req,res,next)=>{
  const scope=await scopeFor(req.user,req.query.branch,req.query.city);
  if(!scope)return res.sendStatus(403);
  req.pushScope=scope;next();
}));
router.get("/campaigns",safe(async(req,res)=>{
  const campaigns=await Campaign.find(req.pushScope).sort({createdAt:-1}).limit(50).select("-customer -author -audit").lean();
  const stats=await Attempt.aggregate([{$match:{campaign:{$in:campaigns.map(c=>c._id)}}},
    {$group:{_id:{campaign:"$campaign",status:"$status",reason:"$reason"},count:{$sum:1}}}]);
  for(const c of campaigns)c.report=stats.filter(r=>String(r._id.campaign)===String(c._id)).map(r=>({status:r._id.status,count:r.count,reason:r._id.reason}));
  const branches=req.user.role==="superadmin"?await require("../models/Branch").find({isActive:true}).select("branchName address.city").lean():[];
  res.json({branches,campaigns,scope:req.pushScope.scope,city:req.pushScope.city,enabled:!!messaging()&&process.env.PUSH_CAMPAIGNS_ENABLED==="true"});
}));
router.post("/campaigns",sendLimit,safe(async(req,res)=>{
  if(!messaging()||process.env.PUSH_CAMPAIGNS_ENABLED!=="true")return res.sendStatus(503);
  const payload=content(req.body);
  const author=req.user.userId;
  const c=await Campaign.findOneAndUpdate({author,requestId:payload.requestId,...req.pushScope},
    {$setOnInsert:{...payload,...req.pushScope,author,state:"scheduled",audit:[{action:"scheduled",actor:author,at:new Date()}]}},
    {upsert:true,new:true});
  res.json({id:c._id,state:c.state});
}));
router.post("/campaigns/:id/cancel",safe(async(req,res)=>{
  if(!/^[a-f0-9]{24}$/i.test(req.params.id))return invalid(res);
  const c=await Campaign.findOneAndUpdate({_id:req.params.id,...req.pushScope,state:"scheduled"},
    {$set:{state:"cancelled"},$push:{audit:{action:"cancelled",actor:req.user.userId,at:new Date()}}});
  if(!c)return res.sendStatus(409);
  res.json({success:true});
}));
module.exports=router;
