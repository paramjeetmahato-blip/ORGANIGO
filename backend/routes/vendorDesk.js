const router=require("express").Router();
const mongoose=require("mongoose");
const {protect,authorize}=require("../middleware/auth");
const {assertStoreAccess}=require("../middleware/storeAccess");
const Branch=require("../models/Branch");
const {Entry,Transfer,History,statusRows}=require("../services/vendorLedger");
const valid=value=>typeof value==="string"&&/^[a-f0-9]{24}$/i.test(value);
const conflict=()=>Object.assign(new Error("Branch, terms or payment changed. Refresh and check the reference."),{status:409});
const profile=require("../services/vendorProfile");
const fields="branchName branchCode address.city franchiseId +fixedPaise vendorCategory organizationId marketplaceEnabled isActive +commissionBps +termsRevision +termsAt";
function summary(b){
  return {id:b._id,name:b.branchName,code:b.branchCode,city:b.address?.city,category:b.vendorCategory,
    enabled:b.marketplaceEnabled,active:b.isActive,fixedPaise:b.fixedPaise,rateBps:b.commissionBps??null,revision:b.termsRevision||0,termsAt:b.termsAt};
}
router.use(protect,authorize("superadmin","admin"),(req,res,next)=>{
  res.set("Cache-Control","private, no-store");
  next();
});
profile.install(router);
require("../services/franchiseVendors").install(router);
router.get("/",authorize("superadmin"),async(req,res)=>{
  const branches=await Branch.find({branchType:"PARTNER"}).select(fields).sort({branchName:1}).lean();
  res.json({branches:branches.map(summary)});
});
router.use("/:id",async(req,res,next)=>{
  const id=req.params.id;
  if(!valid(id))return res.sendStatus(400);
  const branch=await Branch.findOne({_id:id,branchType:"PARTNER"}).select(fields).lean();
  if(!branch)return res.sendStatus(404);
  const perm=req.method==="PUT"?"COMMISSION_MANAGE":req.method==="POST"?"SETTLEMENT_APPROVE":"SETTLEMENT_VIEW";
  if(!await profile.access(req.user,branch,perm)){
    if(req.method!=="GET")return res.sendStatus(403);
    await assertStoreAccess(req.user,id,"VIEW_ACCOUNTS");
  }
  req.vendor=branch;
  next();
});
router.get("/:id",async(req,res)=>{
  const {before}=req.query;
  if(before!==undefined&&!valid(before))return res.sendStatus(400);
  const b=req.vendor;
  const entries=await Entry.find({branchId:b._id,organizationId:b.organizationId,...(before?{_id:{$lt:before}}:{})})
    .sort({_id:-1}).limit(51).lean();
  const rows=await statusRows(entries.slice(0,50));
  res.json({branch:summary(b),rows,next:entries.length>50?rows.at(-1).id:null});
});
router.put("/:id",async(req,res)=>{
  const {category,rateBps,revision,fixedPaise=null}=req.body||{};
  if(fixedPaise!==null&&(!Number.isSafeInteger(fixedPaise)||fixedPaise<0||fixedPaise>10000000||rateBps!==0))return res.sendStatus(400);
  if(!Branch.schema.path("vendorCategory").enumValues.includes(category)||
    !Number.isSafeInteger(rateBps)||rateBps<0||rateBps>10000||!Number.isSafeInteger(revision)||revision<0)
    return res.status(400).json({message:"Invalid category or commission."});
  const actor=req.user.userId;
  await mongoose.connection.transaction(async session=>{
    const branch=await Branch.findOneAndUpdate({_id:req.vendor._id,branchType:"PARTNER",isActive:true,
      ...(revision?{termsRevision:revision}:{$or:[{termsRevision:0},{termsRevision:null}]})},
      {$set:{vendorCategory:category,fixedPaise,commissionBps:rateBps,termsAt:new Date(),termsBy:actor},$inc:{termsRevision:1}},
      {session,runValidators:true,returnDocument:"before"}).select("+commissionBps");
    if(!branch)throw conflict();
    await History.create([{branchId:branch._id,organizationId:branch.organizationId,action:"COMMISSION",actor,previousRate:branch.commissionBps,rateBps,category,revision:revision+1}],{session});
  });
  res.json({message:"Terms saved for new orders."});
});
router.post("/:id/transfers",async(req,res)=>{
  const {ids,reference,total}=req.body||{};
  if(!Array.isArray(ids)||!ids.length||ids.length>50||!ids.every(valid)||new Set(ids).size!==ids.length||
     typeof reference!=="string"||!/^[a-z0-9]{6,40}$/i.test(reference)||!Number.isSafeInteger(total)||total<=0)
    return res.status(400).json({message:"Select payable orders and enter a valid transfer reference."});
  const transfer=reference.toUpperCase();
  const scope={branchId:req.vendor._id,organizationId:req.vendor.organizationId};
  await mongoose.connection.transaction(async session=>{
    const filter={...scope,_id:{$in:ids},transfer:null};
    const entries=await Entry.find(filter).session(session).lean();
    const rows=await statusRows(entries,session);
    if(rows.length!==ids.length||rows.some(row=>row.state!=="Ready")||rows.reduce((sum,r)=>sum+r.due,0)!==total)
      throw conflict();
    await Transfer.create([{...scope,_id:transfer,entries:ids,total,actor:req.user.userId}],{session});
    const result=await Entry.updateMany(filter,{$set:{transfer,recordedAt:new Date()}},{session});
    if(result.modifiedCount!==ids.length)throw conflict();
    await profile.audit(req.vendor,req.user.userId,"SETTLEMENT_RECORDED",session);
  });
  res.json({message:"External transfer recorded."});
});
router.use((err,req,res,next)=>{
  if(res.headersSent)return next(err);
  const code=err.code===11000?409:err.status||err.statusCode;
  if(err.publicMessage)return res.status(code).json({message:err.publicMessage});
  if(code===409)return res.status(409).json({message:conflict().message});
  if(code===403)return res.sendStatus(403);
  res.status(503).json({message:"Vendor records unavailable. Refresh before retrying."});
});
module.exports=router;