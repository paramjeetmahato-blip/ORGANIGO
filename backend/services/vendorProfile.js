const crypto=require("node:crypto");
const mongoose=require("mongoose");
const Branch=require("../models/Branch");
const {History}=require("./vendorLedger");
const {getAuthorizedStores}=require("../middleware/storeAccess");
const check=(ok,message,status=400)=>{if(!ok)throw Object.assign(Error(message),{status,publicMessage:message});};
const states={
  Draft:{"Pending Verification":"UPDATE"},
  "Pending Verification":{"Under Review":"DOCUMENT_VERIFY",Rejected:"REJECT"},
  "Under Review":{Approved:"APPROVE",Rejected:"REJECT"},
  Approved:{Active:"APPROVE",Inactive:"SUSPEND"},
  Active:{Suspended:"SUSPEND",Inactive:"SUSPEND"},
  Suspended:{Active:"REACTIVATE"},Inactive:{Active:"REACTIVATE"},Rejected:{Draft:"UPDATE"}
};
function key(){
  const secret=process.env.VENDOR_DATA_KEY||process.env.JWT_SECRET;
  check(secret?.length>=32,"Configure a stable vendor data key before saving private information.",503);
  return crypto.hkdfSync("sha256",Buffer.from(secret),Buffer.alloc(0),"organigo.vendor.profile.v1",32);
}
function seal(id,data){
  const iv=crypto.randomBytes(12),c=crypto.createCipheriv("aes-256-gcm",key(),iv);
  c.setAAD(Buffer.from(String(id)));
  return Buffer.concat([iv,c.update(JSON.stringify(data)),c.final(),c.getAuthTag()]).toString("base64");
}
function read(b){
  if(!b.vendorPrivate)return {};
  const raw=Buffer.from(b.vendorPrivate,"base64"),c=crypto.createDecipheriv("aes-256-gcm",key(),raw.subarray(0,12));
  c.setAAD(Buffer.from(String(b._id)));c.setAuthTag(raw.subarray(-16));
  return JSON.parse(Buffer.concat([c.update(raw.subarray(12,-16)),c.final()]).toString());
}
function file(data,image=false){
  check(typeof data==="string"&&data.length<=1300000,"Each upload must be under 950 KB.");
  const match=/^data:(image\/png|image\/jpeg|application\/pdf);base64,([A-Za-z0-9+/]+={0,2})$/.exec(data);
  check(match&&(!image||match[1]!=="application/pdf"),"Upload a JPG, PNG or PDF.");
  const raw=Buffer.from(match[2],"base64");
  const magic={"image/png":"89504e470d0a1a0a","image/jpeg":"ffd8ff","application/pdf":"255044462d"};
  check(raw.length>16&&raw.subarray(0,8).toString("hex").startsWith(magic[match[1]]),"Invalid file.");
  return data;
}
function profile(input={},old={}){
  const p={};
  for(const name of ["owner","email","contact","description","pickup","other","account","holder","ifsc","cycle","agreement","fssai","gstin","registration"]){
    const value=input[name]??old[name]??"";
    check(typeof value==="string"&&value.length<=(name==="description"?600:150),"Check "+name);
    p[name]=value.trim();
  }
  if(!p.account)p.account=old.account||"";
  check(!p.email||/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email),"Invalid email.");
  check(!p.account||/^\d{6,20}$/.test(p.account),"Check bank account.");
  check(!p.ifsc||/^[A-Z]{4}0[A-Z0-9]{6}$/.test(p.ifsc),"Invalid IFSC.");
  check(!p.fssai||/^\d{14}$/.test(p.fssai),"Check FSSAI number.");
  check(!p.gstin||/^[0-9]{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/.test(p.gstin),"Check GSTIN.");
  check(["","Daily","Weekly","Monthly"].includes(p.cycle)&&["","Signed","Pending"].includes(p.agreement),"Check settlement cycle and agreement.");
  p.docs={};
  for(const name of ["registration","fssai","gstin"]){
    const v=input.docs?.[name]||{},prior=old.docs?.[name];
    const expiry=v.expiry??prior?.expiry??"";
    check(typeof expiry==="string"&&(!expiry||(/^\d{4}-\d\d-\d\d$/.test(expiry)&&Number.isFinite(Date.parse(expiry))&&new Date(expiry).toISOString().slice(0,10)===expiry)),"Invalid expiry date.");
    if(v.file||prior?.file)p.docs[name]={file:v.file?file(v.file):prior.file,expiry,verified:false};
  }
  for(const name of ["logo","photo","photo2"])if(input[name]||old[name])p[name]=input[name]?file(input[name],true):old[name];
  check(JSON.stringify(p).length<4200000,"Combined files are too large. Use smaller files.");
  return p;
}
function schedule(v){
  const clock=t=>typeof t==="string"&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t);
  check(v&&clock(v.open)&&clock(v.close)&&typeof v.closed==="boolean"&&typeof v.accept==="boolean"&&
    Number.isInteger(v.minutes)&&v.minutes>=0&&v.minutes<=720&&Array.isArray(v.holidays)&&v.holidays.length<=7&&
    v.holidays.every(d=>Number.isInteger(d)&&d>=0&&d<7),"Invalid operating hours.");
  const {open,close,closed,accept,minutes,holidays}=v;
  return {open,close,closed,accept,minutes,holidays};
}
function location(b,v){
  const {latitude,longitude,radius}=v;
  check(Number.isFinite(latitude)&&Math.abs(latitude)<=90&&Number.isFinite(longitude)&&Math.abs(longitude)<=180&&
    Number.isFinite(radius)&&radius>0&&radius<=100,"Check pickup coordinates and delivery radius.");
  b.location={latitude,longitude};b.deliveryRadiusKm=radius;
}
function complete(b,p,verify){
  check(p.owner&&p.email&&p.holder&&p.account&&p.ifsc&&p.pickup&&p.cycle&&p.agreement==="Signed"&&b.vendorCategory&&
    b.commissionBps!=null&&b.vendorSchedule&&Number.isFinite(b.location?.latitude)&&Number.isFinite(b.location?.longitude),
    "Complete owner, pickup, banking, agreement, operating hours and commission.");
  check(b.vendorCategory!=="OTHER"||p.other,"Enter the custom business type.");
  check(p.registration&&p.docs?.registration&&(!p.fssai||p.docs.fssai)&&(!p.gstin||p.docs.gstin),"Upload registration and all applicable documents.");
  for(const [name,doc] of Object.entries(p.docs)){
    check(p[name]&&(name!=="fssai"||doc.expiry),"Document number or FSSAI expiry missing.");
    check(!doc.expiry||end(doc.expiry)>Date.now(),"Replace expired documents.");
    if(verify)check(doc.verified,"Verify every document first.");
  }
}
const end=date=>Date.parse(date+"T00:00:00+05:30")+86400000;
async function audit(b,actor,action,session,changes={}){
  await History.create([{branchId:b._id,organizationId:b.organizationId,actor,action,...changes}],{session});
}
async function access(user,b,permission,session=null){
  if(user.role==="superadmin")return true;
  if(["APPROVE","PERMISSION_MANAGE"].includes(permission))return false;
  const stores=await getAuthorizedStores(user,"VENDOR_"+permission,{session});
  return stores.some(s=>["VIEW","UPDATE","SETTLEMENT_VIEW"].includes(permission)&&String(s._id)===String(b._id)&&String(s.organizationId)===String(b.organizationId)||
    ["FRANCHISE","OWN"].includes(s.branchType)&&String(s._id)===String(b.franchiseId)&&["VIEW","UPDATE","DOCUMENT_VERIFY","REJECT","SUSPEND","REACTIVATE","COMMISSION_MANAGE","SETTLEMENT_VIEW","SETTLEMENT_APPROVE"].includes(permission));
}
async function creation(b,body,actor,session){
  if(b.branchType!=="PARTNER")return;
  b.vendorStatus="Draft";b.vendorCode=b.branchCode;
  if(body.profile){
    const p=profile(body.profile);
    b.vendorPrivate=seal(b._id,p);
    b.vendorSchedule=schedule(body.schedule);
    location(b,body);
    b.vendorFingerprint=crypto.createHash("sha256").update([b.phone,b.address.pincode,b.address.addressLine,b.branchName].join("|").toLowerCase().replace(/\s/g,"")).digest("hex");
  }
  if(body.fixedPaise!=null){
    check(Number.isSafeInteger(body.fixedPaise)&&body.fixedPaise>=0&&body.fixedPaise<=10000000,"Check fixed fee.");
    b.fixedPaise=body.fixedPaise;b.commissionBps=0;
  }
  await b.save({session});
  await audit(b,actor,"REGISTER",session,{to:"Draft"});
}
const select="+vendorPrivate +vendorSchedule +commissionBps +fixedPaise +termsRevision";
function install(router){
  router.get("/profile/:id",async(req,res)=>{
    check(/^[a-f\d]{24}$/i.test(req.params.id),"Invalid vendor.");
    const b=await Branch.findOne({_id:req.params.id,branchType:"PARTNER"}).select(select).lean();
    check(b&&await access(req.user,b,"VIEW"),"Not authorized.",403);
    const owner=req.user.role==="superadmin";
    const p=read(b),docs={};
    for(const [k,d] of Object.entries(p.docs||{}))docs[k]={expiry:d.expiry,verified:d.verified};
    const status=b.vendorStatus||"Active";
    const actions=[];
    for(const [to,perm] of Object.entries(states[status]||{}))if((status!=="Inactive"||owner)&&await access(req.user,b,perm))actions.push(to);
    const history=await History.find({branchId:b._id}).select("actor action from to createdAt fields organizationId").sort({_id:-1}).limit(100).lean();
    const verify=await access(req.user,b,"DOCUMENT_VERIFY");
    const canRead=!owner&&await access(req.user,b,"SETTLEMENT_VIEW");
    const canRecord=canRead&&await access(req.user,b,"SETTLEMENT_APPROVE");
    const terms=!owner&&await access(req.user,b,"COMMISSION_MANAGE")?
      {id:b._id,name:b.branchName,code:b.branchCode,category:b.vendorCategory,active:b.isActive,
        fixedPaise:b.fixedPaise,rateBps:b.commissionBps,revision:b.termsRevision||0}:undefined;
    res.json({status,actions,verify,canRead,canRecord,terms,edit:await access(req.user,b,"UPDATE"),revision:b.vendorRevision||0,
      history,location:b.location,radius:b.deliveryRadiusKm,schedule:b.vendorSchedule,
      profile:{description:p.description,other:p.other,pickup:p.pickup,photo:p.photo,photo2:p.photo2,logo:p.logo,
        ...(owner||verify?{owner:p.owner,contact:p.contact,email:p.email,registration:p.registration,fssai:p.fssai,gstin:p.gstin,docs}:{}),
        ...(owner?{cycle:p.cycle,agreement:p.agreement,holder:p.holder,ifsc:p.ifsc,last4:p.account?.slice(-4)}:{})}});
  });
  router.post("/profile/:id",async(req,res)=>{
    const {action,revision,to,name}=req.body||{};
    check(/^[a-f\d]{24}$/i.test(req.params.id)&&Number.isSafeInteger(revision),"Invalid vendor revision.");
    const result=await mongoose.connection.transaction(async session=>{
      const b=await Branch.findOne({_id:req.params.id,branchType:"PARTNER"}).select(select).session(session);
      check(b&&await access(req.user,b,"VIEW",session),"Not authorized.",403);
      check((b.vendorRevision||0)===revision,"Refresh the vendor record.",409);
      const p=read(b),from=b.vendorStatus||"Active",actor=req.user.userId;
      const requireAccess=async perm=>check(await access(req.user,b,perm,session),"Not authorized.",403);
      if(action==="STATUS"){
        check(typeof to==="string"&&Object.hasOwn(states[from]||{},to),"Invalid status change.",409);
        await requireAccess(states[from][to]);
        if(to==="Active"&&from!=="Approved")check(req.user.role==="superadmin"||b.vendorStatus==="Suspended","Super Admin activation required.",403);
        if(["Pending Verification","Approved","Active"].includes(to)&& (b.vendorCode||b.vendorPrivate)){
          complete(b,p,to!=="Pending Verification");
          const deadlines=Object.values(p.docs).filter(d=>d.expiry).map(d=>end(d.expiry));
          b.vendorExpiry=deadlines.length?new Date(Math.min(...deadlines)):null;
        }
        b.vendorStatus=to;
      }else if(action==="VERIFY"||action==="DOWNLOAD"){
        await requireAccess("DOCUMENT_VERIFY");
        check(typeof name==="string"&&Object.hasOwn(p.docs||{},name),"Unknown document.");
        if(action==="DOWNLOAD"){
          await audit(b,actor,action,session,{fields:[name]});
          return {file:p.docs[name].file};
        }
        check(from==="Under Review","Start review first.");
        p.docs[name].verified=true;b.vendorPrivate=seal(b._id,p);
      }else if(action==="PROFILE"){
        await requireAccess("UPDATE");
        check(["Draft","Inactive","Suspended"].includes(from)&&req.user.role==="superadmin","Use an inactive draft and Super Admin access.",403);
        b.vendorPrivate=seal(b._id,profile(req.body.profile,p));location(b,req.body);
        b.vendorSchedule=schedule(req.body.schedule);b.vendorStatus="Draft";
      }else if(action==="HOURS"){
        await requireAccess("UPDATE");
        b.vendorSchedule=schedule(req.body.schedule);
      }else check(false,"Invalid vendor action.");
      b.vendorRevision=revision+1;
      await b.save({session});
      await audit(b,actor,action,session,{from,to:b.vendorStatus||from,fields:action==="VERIFY"?[name]:undefined});
      return {message:"Vendor record updated."};
    });
    res.json(result);
  });
}
module.exports={install,creation,access,audit};
