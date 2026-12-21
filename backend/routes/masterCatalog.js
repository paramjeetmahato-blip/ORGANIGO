const mongoose=require("mongoose");
const masterScope={catalogBranch:null,reviewState:{$in:["PENDING","APPROVED","DISABLED","REJECTED"]}};
function metadata(body){
  const brand=body.brand??"";
  const gstRate=body.gstRate==="" || body.gstRate==null ? null : Number(body.gstRate);
  if(typeof brand!=="string" || brand.length>80 || (gstRate!==null &&
    (!["string","number"].includes(typeof body.gstRate) || !/^\d{1,3}(\.\d{1,2})?$/.test(String(body.gstRate)) || gstRate>100))){
    throw Object.assign(new Error("Check brand and GST percentage."),{statusCode:400});
  }
  return {brand:brand.trim(),gstRate};
}
function templates(rows){
  const invalid=()=>{throw Object.assign(new Error("Use distinct cuts and weights from 1 to 25000 g, up to 12 packs."),{statusCode:400})};
  if(!Array.isArray(rows)||rows.length>12)invalid();
  const used=new Set();
  return rows.map(row=>{
    const {style,grams}=row||{};
    if(!["Whole","Peeled","Diced","Sliced","Chopped","Grated"].includes(style)||
        !Number.isSafeInteger(grams)||grams<1||grams>25000||used.has(style+grams))invalid();
    used.add(style+grams);
    return {style,grams};
  });
}
function validVersion(value){
  return typeof value==="string" && Number.isFinite(Date.parse(value)) && new Date(value).toISOString()===value;
}
function publication(action){
  return ({
    approve:{from:"PENDING",to:"APPROVED"},reject:{from:"PENDING",to:"REJECTED"},
    disable:{from:"APPROVED",to:"DISABLED"},enable:{from:"DISABLED",to:"APPROVED"}
  })[typeof action==="string" && ["approve","reject","disable","enable"].includes(action)?action:""];
}
function register(router,{Product,protect,authorize,buildProductData,upload,sendError}){
  const owner=[protect,authorize("superadmin")];
  const run=handler=>async(req,res)=>{
    res.set("Cache-Control","private, no-store");
    try {await handler(req,res)}catch(error){sendError(res,error,"Unable to update the master catalogue.")}
  };
  router.get("/master/all",...owner,run(async(req,res)=>{
    const products=await Product.find(masterScope).populate("requestedBranch","branchName").sort({updatedAt:-1}).lean();
    res.json({success:true,products});
  }));
  const save=run(async(req,res)=>{
    const id=req.params.id;
    const existing=id && mongoose.isObjectIdOrHexString(id) ? await Product.findOne({...masterScope,_id:id}) : null;
    if(id && !existing)return res.status(404).json({message:"Product not found."});
    if(existing && (!validVersion(req.body.updatedAt) || req.body.unit!==existing.unit))
      return res.status(400).json({message:"Use a new listing for a different pack."});
    const data=await buildProductData(req.body,existing);
    if(!data.categoryId || !data.unit || data.pricingMode!=="single" || data.variants.length || data.bulkPriceTiers.length)
      return res.status(400).json({message:"Select a category and one pack size."});
    Object.assign(data,metadata(req.body),{stock:0,purchasePrice:0});
    if(req.body.packTemplates!==undefined)data.packTemplates=templates(req.body.packTemplates);
    delete data.isActive;
    await upload(data);
    const product=id ? await Product.findOneAndUpdate({...masterScope,_id:id,updatedAt:req.body.updatedAt},
      {$set:data},{returnDocument:"after",runValidators:true}) :
      await Product.create({...data,reviewState:"APPROVED",isActive:true,reviewedBy:req.user.userId});
    if(!product)return res.status(409).json({message:"Product changed. Refresh first."});
    res.json({success:true,product,message:"Master saved. Each store sets its own stock and price."});
  });
  router.post("/master",...owner,save);
  router.put("/master/:id",...owner,save);
  router.patch("/master/:id/review",...owner,run(async(req,res)=>{
    const step=publication(req.body.action);
    if(!step || !mongoose.isObjectIdOrHexString(req.params.id) || !validVersion(req.body.updatedAt))
      return res.status(400).json({message:"Invalid review."});
    const product=await Product.findOneAndUpdate({catalogBranch:null,_id:req.params.id,reviewState:step.from,updatedAt:req.body.updatedAt},
      {$set:{reviewState:step.to,isActive:step.to==="APPROVED",reviewedBy:req.user.userId}},
      {returnDocument:"after",runValidators:true});
    if(!product)return res.status(409).json({message:"Review changed. Reload the catalogue."});
    res.json({success:true});
  }));
}
module.exports={register,metadata,publication,templates};
