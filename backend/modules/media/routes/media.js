"use strict";
const express=require("express");
const {rateLimit}=require("express-rate-limit");
const mongoose=require("mongoose");
const {protect,authorize}=require("../../../middleware/auth");
const Asset=require("../models/MediaAsset");
const {upload}=require("../services/assets");
const {MAX_BYTES,FOLDERS,namespace,error}=require("../validators/image");
const router=express.Router();
router.use(protect,authorize("superadmin"),(req,res,next)=>{
  res.set("Cache-Control","private, no-store");
  if(req.user.portal!=="super-admin")return res.status(403).json({success:false,message:"Super Admin portal required."});
  next();
});
const handler=fn=>async(req,res)=>{
  try{await fn(req,res);}catch(e){
    const status=[400,404,409,413,429,503].includes(e?.statusCode)?e.statusCode:503;
    res.status(status).json({success:false,message:e?.statusCode===status?e.message:"Media service temporarily unavailable."});
  }
};
const limit=rateLimit({windowMs:15*60000,limit:40,standardHeaders:"draft-8",legacyHeaders:false,message:{success:false,message:"Upload limit reached."}});
let active=0;
function bounded(req,res,next){
  if(active>=2)return res.status(429).json({success:false,message:"Two uploads are already processing. Retry shortly."});
  // Hold the slot until processing ends, even if the client disconnects.
  active++;
  express.raw({type:"application/octet-stream",limit:MAX_BYTES,inflate:false})(req,res,async err=>{
    try{
      if(err)return res.status(err.status===413?413:400).json({success:false,message:"Invalid or oversized upload."});
      if(!req.is("application/octet-stream"))return res.status(400).json({success:false,message:"Binary image required."});
      await handler(async(req,res)=>{
        const result=await upload(req.body,req.query,req.user.userId);
        const {history,...asset}=result.asset.toObject();
        res.status(result.duplicate?200:201).json({success:true,duplicate:result.duplicate,asset});
      })(req,res);
    }finally{active--;}
  });
}
router.post("/upload",limit,bounded);
router.get("/",handler(async(req,res)=>{
  const n=namespace();
  if(Object.keys(req.query).some(k=>!["page","folder","search","status"].includes(k)))throw error("Unknown media filter.");
  const p=req.query.page??"1",f=req.query.folder??"",s=req.query.search??"",status=req.query.status??"active";
  if(typeof p!=="string"||!/^\d{1,4}$/.test(p)||Number(p)<1||Number(p)>1000||typeof f!=="string"||(f&&!FOLDERS.includes(f))||typeof s!=="string"||s.length>150||!["active","archived","all"].includes(status))throw error("Invalid media filter.");
  const filter={namespace:n,scope:"GLOBAL",state:"READY"};
  if(f)filter.folder=f;
  if(status!=="all")filter.archived=status==="archived";
  if(s.trim())filter.originalFilename={$regex:s.trim().replace(/[.*+?^${}()|[\]\\]/g,"\\$&"),$options:"i"};
  const [assets,total,stats]=await Promise.all([
    Asset.find(filter).sort({createdAt:-1,_id:-1}).skip((Number(p)-1)*24).limit(24).lean(),
    Asset.countDocuments(filter),
    Asset.aggregate([{$match:{namespace:n,scope:"GLOBAL",state:"READY"}},{$group:{_id:null,count:{$sum:1},bytes:{$sum:"$bytes"},archived:{$sum:{$cond:["$archived",1,0]}}}}])
  ]);
  res.json({success:true,assets,total,page:Number(p),pages:Math.ceil(total/24),folders:FOLDERS,namespace:n,stats:stats[0]||{count:0,bytes:0,archived:0}});
}));
function rowFilter(req){
  if(!/^[a-f0-9]{24}$/i.test(req.params.id))throw error("Invalid media ID.");
  return {_id:new mongoose.Types.ObjectId(req.params.id),namespace:namespace(),scope:"GLOBAL",state:"READY"};
}
router.get("/:id/usage",handler(async(req,res)=>{
  const row=await Asset.findOne(rowFilter(req)).lean();
  if(!row)throw error("Media not found.",404);
  const Product=require("../../../models/Product"),Library=require("../../../models/ProductImageLibrary");
  const [products,sets]=await Promise.all([
    Product.countDocuments({$or:[{image:row.secureUrl},{images:row.secureUrl}]}),
    Library.countDocuments({images:row.secureUrl})
  ]);
  res.json({success:true,products,imageSets:sets,complete:false,coverage:"Exact URLs in Product and ProductImageLibrary only. Other references not yet scanned."});
}));
router.get("/:id/history",handler(async(req,res)=>{
  const row=await Asset.findOne(rowFilter(req)).select("history").lean();
  if(!row)throw error("Media not found.",404);
  res.json({success:true,history:row.history.slice(-100).reverse()});
}));
router.patch("/:id/archive",handler(async(req,res)=>{
  if(!req.body||Object.keys(req.body).length!==1||typeof req.body.archived!=="boolean")throw error("Invalid archive request.");
  const archived=req.body.archived,key=rowFilter(req);
  const asset=await Asset.findOneAndUpdate({...key,archived:!archived},{$set:{archived},$push:{history:{action:archived?"ARCHIVED":"RESTORED",actor:req.user.userId,at:new Date()}}},{new:true,runValidators:true});
  const current=asset||await Asset.findOne(key);
  if(!current)throw error("Media not found.",404);
  res.json({success:true,asset:current});
}));
// No permanent deletion until all legacy, CMS, historical and static
// references can be proven safe. Archive leaves existing CDN URLs intact.
module.exports=router;
