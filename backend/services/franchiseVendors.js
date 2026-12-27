const mongoose=require("mongoose");
const Branch=require("../models/Branch");
const Organization=require("../models/Organization");
const {assertStoreAccess}=require("../middleware/storeAccess");
const {authorize}=require("../middleware/auth");
const ref=mongoose.Schema.Types.ObjectId;
const leadSchema=new mongoose.Schema({
  franchiseId:ref,actor:ref,branchName:String,phone:String,addressLine:String,pincode:String,
  vendorCategory:String,city:String,state:String,status:{type:String,default:"Pending"},
  reviewedBy:ref,branchId:ref
},{timestamps:true});
leadSchema.index({franchiseId:1,status:1});
leadSchema.index({franchiseId:1,phone:1,branchName:1},{unique:true,partialFilterExpression:{status:"Pending"}});
const Lead=mongoose.model("VendorApplication",leadSchema);
const valid=id=>typeof id==="string"&&/^[a-f\d]{24}$/i.test(id);
const clean=s=>typeof s==="string"?s.trim().replace(/\s+/g," ").toLowerCase():"";
function fail(message,status=400){throw Object.assign(Error(message),{status,publicMessage:message});}
async function franchise(id,address,session=null){
  if(!valid(id))fail("Choose a franchise.");
  const b=await Branch.findOne({_id:id,isActive:true,branchType:"FRANCHISE"}).session(session).lean();
  if(!b||!await Organization.exists({_id:b.organizationId,isActive:true,approvalStatus:"APPROVED"}).session(session))
    fail("Choose an active franchise.");
  if(!clean(b.address?.city)||!clean(b.address?.state))fail("Complete the franchise address first.");
  if(address&&["city","state"].some(k=>clean(address[k])!==clean(b.address[k])))
    fail("Vendor city and state must match the franchise.");
  return b;
}
async function assign(body,address,branchId,actor,session){
  if(body.franchiseId){
    const office=valid(body.franchiseId)&&await Branch.findById(body.franchiseId).session(session);
    if(office?.branchType==="OWN"){
      if(!office.isActive||clean(office.address.city)!==clean(address.city)||clean(office.address.state)!==clean(address.state))fail("Invalid managing store.");
    }else await franchise(body.franchiseId,address,session);
  }
  if(body.applicationId){
    if(!valid(body.applicationId)||!body.franchiseId)fail("Invalid application.");
    const result=await Lead.updateOne({_id:body.applicationId,status:"Pending",franchiseId:body.franchiseId},
      {$set:{status:"Approved",reviewedBy:actor,branchId}},{session});
    if(!result.modifiedCount)fail("Application already reviewed or reassigned.",409);
  }
}
async function authorized(req,id,create=false){
  const permission=create?"VENDOR_CREATE":"VENDOR_VIEW";
  let branch;
  try{branch=await assertStoreAccess(req.user,id,permission);}
  catch(err){
    if(err.status!==403)throw err;
    if(!create){
      const stores=await require("../middleware/storeAccess").getAuthorizedStores(req.user,"VENDOR_CREATE");
      if(stores.some(o=>o.branchType!=="PARTNER"&&String(o._id)===String(id)))return {...await Branch.findById(id).lean(),createOnly:true};
    }
    branch=await assertStoreAccess(req.user,id,"MANAGE_VENDORS");
    if(branch.branchType!=="FRANCHISE")fail("Permission required.",403);
  }
  if(branch.branchType==="FRANCHISE")return franchise(id);
  if(branch.branchType==="PARTNER"&&create)fail("Only a managing store can request a vendor.",403);
  return Branch.findById(id).lean();
}
function install(router){
  router.get("/network",async(req,res)=>{
    const owner=req.user.role==="superadmin";
    const selected=owner?null:await authorized(req,req.query.branch);
    const scope=owner?{}:selected.createOnly?{_id:null}:selected.branchType==="PARTNER"?{_id:selected._id}:{franchiseId:selected._id};
    const branches=await Branch.find({branchType:"PARTNER",...scope})
      .select("branchName branchCode vendorStatus vendorCode vendorExpiry address city phone vendorCategory franchiseId marketplaceEnabled isActive "+(owner?"+commissionBps +fixedPaise":""))
      .sort({branchName:1}).lean();
    const offices=await Branch.find(owner?{branchType:{$in:["FRANCHISE","OWN"]}}:{_id:selected._id})
      .select("branchName branchType branchCode address.city address.state isActive").lean();
    const applications=selected?.createOnly||selected?.branchType==="PARTNER"?[]:await Lead.find({...scope,status:"Pending"}).select("-actor").sort({createdAt:-1}).lean();
    const organizations=owner?await Organization.find({isActive:true,approvalStatus:"APPROVED"}).select("businessName organizationCode").lean():[];
    res.json({branches,offices,applications,organizations});
  });
  router.post("/applications",authorize("admin"),async(req,res)=>{
    const data=req.body||{};
    const office=await authorized(req,data.franchiseId,true);
    const {branchName,phone,addressLine,pincode,vendorCategory}=data;
    if(![branchName,addressLine].every(x=>typeof x==="string"&&x.trim().length>=2&&x.length<=90)||
      typeof phone!=="string"||!/^[6-9]\d{9}$/.test(phone)||typeof pincode!=="string"||!/^[1-9]\d{5}$/.test(pincode)||
      !Branch.schema.path("vendorCategory").enumValues.includes(vendorCategory))fail("Check the vendor and contact details.");
    try{await Lead.create({branchName:branchName.trim(),phone,addressLine,pincode,vendorCategory,franchiseId:office._id,
      city:office.address.city,state:office.address.state,actor:req.user.userId});}catch(err){if(err.code===11000)fail("This application is already pending.",409);throw err;}
    res.json({message:"Application sent to Super Admin."});
  });
  router.post("/applications/:id/reject",authorize("superadmin"),async(req,res)=>{
    if(!valid(req.params.id))fail("Invalid application.");
    const result=await Lead.updateOne({_id:req.params.id,status:"Pending"},{$set:{status:"Rejected",reviewedBy:req.user.userId}});
    if(!result.modifiedCount)fail("Already reviewed.",409);
    res.json({message:"Application rejected."});
  });
  router.put("/network/:id",authorize("superadmin"),async(req,res)=>{
    const {franchiseId,previous}=req.body||{};
    if(!valid(req.params.id)||(franchiseId!==null&&!valid(franchiseId))||(previous!==null&&!valid(previous)))fail("Invalid assignment.");
    await mongoose.connection.transaction(async session=>{
      const branch=await Branch.findOne({_id:req.params.id,branchType:"PARTNER",franchiseId:previous}).session(session);
      if(!branch)fail("Assignment changed. Refresh and try again.",409);
      if(franchiseId)await assign({franchiseId},branch.address||{},branch._id,req.user.userId,session);
      branch.franchiseId=franchiseId;
      await branch.save({session});
      await require("./vendorProfile").audit(branch,req.user.userId,"ASSIGN",session);
    });
    res.json({message:"Vendor assignment updated."});
  });
}
module.exports={install,assign};