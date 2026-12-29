"use strict";
const router=require("express").Router();
const {protect,authorize}=require("../middleware/auth");
const Subscription=require("../models/Subscription");
const Delivery=require("../models/SubscriptionDelivery");
const {publicDraft}=require("../utils/subscriptionDraftPersistence");
const {createCustomerDraft}=require("../utils/subscriptionCustomerService");
router.use(protect,authorize("customer"));
router.use((req,res,next)=>{res.set("Cache-Control","no-store");next();});
const validId=v=>typeof v==="string"&&/^[a-f0-9]{24}$/i.test(v);
function run(handler){
  return async(req,res)=>{
    try{res.json({success:true,...await handler(req)});}
    catch(error){
      const status=[400,401,403,404,409,503].includes(error.status)?error.status:500;
      res.status(status).json({success:false,message:status===500?"Subscription service unavailable.":error.message});
    }
  };
}
const error=(status,message)=>{throw Object.assign(new Error(message),{status});};
const owned=req=>({customerId:req.user.userId,status:"DRAFT","enrollment.requestId":{$type:"string"}});
router.get("/mine",run(async req=>{
  const page=Number(req.query.page??1);
  if(!Number.isSafeInteger(page)||page<1||page>1000)error(400,"Invalid page.");
  const rows=await Subscription.find(owned(req)).select("-enrollment.address -enrollment.requestHash").sort({createdAt:-1,_id:-1}).skip((page-1)*20).limit(21).lean();
  return {drafts:rows.slice(0,20).map(publicDraft),page,hasMore:rows.length>20};
}));
router.get("/mine/:id",run(async req=>{
  if(!validId(req.params.id))error(404,"Subscription not found.");
  const row=await Subscription.findOne({...owned(req),_id:req.params.id}).select("-enrollment.address -enrollment.requestHash").lean();
  if(!row)error(404,"Subscription not found.");
  const deliveries=await Delivery.find({subscriptionId:row._id,organizationId:row.organizationId,branchId:row.branchId})
    .select("date slotCode cutoffAt status quantity -_id").sort({date:1}).limit(365).lean();
  return {draft:publicDraft(row),deliveries};
}));
// Unpublished offers return 409; there is no activation, receipt verification or payment collection endpoint.
router.post("/drafts",run(async req=>createCustomerDraft(req.user.userId,req.body)));
module.exports=router;
