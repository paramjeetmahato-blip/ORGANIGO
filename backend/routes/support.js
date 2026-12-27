const router = require("express").Router();
const {rateLimit} = require("express-rate-limit");
const {protect,authorize} = require("../middleware/auth");
const Thread = require("../models/SupportThread");

router.use("/tickets",require("./orderSupport"));
router.use(protect, authorize("customer","superadmin"), (req,res,next)=>{
  res.set("Cache-Control","private, no-store");
  next();
});
const sendLimit = rateLimit({
  windowMs:60000,limit:15,keyGenerator:req=>req.user.userId,
  message:{message:"Please wait a minute before sending again."}
});

router.get("/inbox",authorize("superadmin"),async(req,res)=>{
  const page = Number(req.query.page || 0);
  if (!Number.isSafeInteger(page) || page<0 || page>10000) return res.sendStatus(400);
  const rows=await Thread.find().select("waiting updatedAt").sort({waiting:-1,updatedAt:-1,_id:1})
    .skip(page*30).limit(31).lean();
  res.json({rows:rows.slice(0,30),more:rows.length>30});
});

function scope(req,res,next){
  if(req.user.role==="customer" && req.params.id==="mine"){
    req.threadFilter={customer:req.user.userId};
  } else if(req.user.role==="superadmin" && /^[a-f0-9]{24}$/i.test(req.params.id)){
    req.threadFilter={_id:req.params.id};
  } else return res.sendStatus(403);
  next();
}
const view = "waiting messages.text messages.sender messages.at messages._id";
router.get("/:id",scope,async(req,res)=>{
  const thread=await Thread.findOne(req.threadFilter).select(view).lean();
  res.json({messages:thread?.messages||[],waiting:Boolean(thread?.waiting)});
});
router.post("/:id",scope,sendLimit,async(req,res)=>{
  const text=typeof req.body?.text==="string"?req.body.text.trim():"";
  if (!text || text.length>600) return res.status(400).json({message:"Enter 1 to 600 characters."});
  const waiting=req.user.role==="customer";
  const message={text,sender:req.user.role,actor:req.user.userId,at:new Date()};
  const thread=await Thread.findOneAndUpdate(req.threadFilter,{
    $set:{waiting},$push:{messages:{$each:[message],$slice:-100}}
  },{upsert:waiting,returnDocument:"after",runValidators:true}).select(view).lean();
  if(!thread) return res.sendStatus(404);
  res.json({messages:thread.messages,waiting:thread.waiting});
});
router.use((err,req,res,next)=>{
  if(res.headersSent)return next(err);
  res.status(503).json({message:"Support is unavailable. Please retry."});
});
module.exports=router;
