const {Device,Preference,Campaign,Attempt}=require("../models/WebPush");
const {hash,open,orderEvents}=require("./pushPolicy");
const {getAuthorizedStores}=require("../middleware/storeAccess");
const Order=require("../models/Order");
const User=require("../models/User");
const Subscription=require("../models/Subscription");
const Branch=require("../models/Branch");
const Product=require("../models/Product");
const Category=require("../models/Category");
const minute=60000,day=1440*minute;
let messenger;
function messaging(){
  if(process.env.PUSH_ENABLED!=="true"||!process.env.FIREBASE_PROJECT_ID||(!process.env.FIREBASE_SERVICE_ACCOUNT_JSON&&!process.env.GOOGLE_APPLICATION_CREDENTIALS)||!/^[a-f0-9]{64}$/i.test(process.env.PUSH_TOKEN_KEY||""))return null;
  if(!messenger){
    const {initializeApp,cert,applicationDefault}=require("firebase-admin/app");
    const credential=process.env.FIREBASE_SERVICE_ACCOUNT_JSON?
      cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON)):applicationDefault();
    const app=initializeApp({credential,projectId:process.env.FIREBASE_PROJECT_ID},"organigo-push");
    messenger=require("firebase-admin/messaging").getMessaging(app);
  }
  return messenger;
}
async function scopeFor(user,branch,city){
  if(city){
    if(user.role!=="superadmin"||branch||typeof city!=="string"||!city.trim()||city.length>100)return null;
    if(!await Branch.exists({isActive:true,"address.city":city}))return null;
    return {scope:"city",city,branch:null,organization:null};
  }
  if(user.role==="superadmin"&&!branch)return {scope:"global",branch:null,organization:null,city:""};
  if(!["superadmin","admin"].includes(user.role)||!branch) return null;
  const stores=await getAuthorizedStores(user,"SEND_PUSH",{allowSuperAdmin:true});
  const store=stores.find(s=>String(s._id)===String(branch)&&(user.role==="superadmin"||s.branchType==="OWN"));
  if(!store)return null;
  const found=await Branch.findOne({_id:store._id,organizationId:store.organizationId,isActive:true}).select("address.city").lean();
  if(!found)return null;
  return {scope:"branch",branch:store._id,organization:store.organizationId,city:found.address?.city||""};
}
const transientCodes=new Set(["messaging/server-unavailable","messaging/internal-error"]);
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function deliver(device,event,campaign,sender=messaging(),{wait=delay,authorizeRetry}={}){
  if(!sender)return;
  const current=await Device.findOne({_id:device._id,active:true,expires:{$gt:new Date()},
    tokenHash:device.tokenHash,customer:device.customer||null,boundAt:{$lte:event.at}}).select("+secret").lean();
  if(!current||!current.marker)return;
  if(current.customer){
    if(!await User.exists({_id:current.customer,role:"customer",isActive:true})||
      !await Preference.exists({customer:current.customer,[event.topic]:true}))return;
  }else if(process.env.PUSH_GUESTS_ENABLED!=='true'||!current.guestProducts||event.topic!=="products"||campaign?.scope!=="global"||campaign.audience!=="eligible")return;
  if(campaign && await Attempt.exists({device:device._id,campaign:{$ne:null},status:"accepted",createdAt:{$gt:new Date(Date.now()-day)}}))return;
  let attempt;
  try{
    attempt=await Attempt.create({device:device._id,eventKey:event.key,campaign:campaign?._id,status:"sending"});
  }catch(e){if(e.code===11000)return;throw e}
  const payload={data:{
      title:event.title,message:event.message,url:event.url,image:event.image||"",
      marker:current.marker,tag:hash(event.key),timestamp:String(+event.at)
    },webpush:{headers:{TTL:"3600",Urgency:campaign?"normal":"high"}}};
  // One bounded retry for explicit temporary provider errors, reusing the
  // same per-device attempt and notification tag. Do not retry unknown errors.
  for(let retry=0;retry<=1;retry++){
    try{
      await sender.send({...payload,token:open(current.secret)});
      attempt.status="accepted";
      attempt.reason=undefined;
      break;
    }catch(e){
      attempt.status="failed";
      attempt.reason=String(e.code||"delivery-error").slice(0,90);
      if(["messaging/registration-token-not-registered","messaging/invalid-registration-token"].includes(e.code)){
        await Device.updateOne({_id:device._id,tokenHash:device.tokenHash,marker:current.marker},{$set:{active:false},$unset:{secret:1}});
        break;
      }
      if(retry||!transientCodes.has(e.code)||!current.customer||(campaign&&!authorizeRetry))break;
      await wait(1000);
      if(campaign&&!await authorizeRetry())break;
      if(!await Device.exists({_id:device._id,active:true,expires:{$gt:new Date()},tokenHash:device.tokenHash,customer:current.customer,marker:current.marker})||
         !await User.exists({_id:current.customer,role:"customer",isActive:true})||
         !await Preference.exists({customer:current.customer,[event.topic]:true}))break;
    }
  }
  await attempt.save();
}
async function notify(customer,event){
  if(!customer||!event.at||!Number.isFinite(+event.at))return;
  const devices=await Device.find({customer,active:true,boundAt:{$lte:event.at}}).lean();
  for(const device of devices)await deliver(device,event);
}
async function transactions(since,now){
  // Read committed state. No external calls in an order transaction.
  for await(const order of Order.find({updatedAt:{$gte:since,$lte:now}})
    .readConcern("majority").select("userId status statusHistory riderId riderAssignedAt updatedAt refundStatus refundedAt").lean().cursor()){
    for(const event of orderEvents(order))if(event.at>=since&&event.at<=now)await notify(order.userId,event);
  }
}
async function reminders(now){
  for(const [field,title] of [["nextDeliveryAt","Subscription delivery coming up"],["endDate","Your subscription ends soon"]]){
    for await(const row of Subscription.find({status:"ACTIVE",[field]:{$gt:now,$lte:new Date(+now+day)}})
      .select("customerId "+field).lean().cursor()){
      await notify(row.customerId,{key:"plan:"+row._id+":"+field+":"+Number(row[field]),topic:"subscriptions",title,
        message:"Check your plan in ORGANIGO.",at:now,url:"/account"});
    }
  }
}
async function recipients(c){
  const cityBranches=c.scope==="city"?await Branch.distinct("_id",{isActive:true,"address.city":c.city}):null;
  const scope=cityBranches?{"store.branchId":{$in:cityBranches}}:c.branch?{"store.branchId":c.branch,"store.organizationId":c.organization}:{};
  const where={...scope,status:"Delivered"};
  if(c.customer)where.userId=c.customer;
  if(c.audience==="subscription")return Subscription.distinct("customerId",{status:"ACTIVE",...(cityBranches?{branchId:{$in:cityBranches}}:c.branch?{branchId:c.branch,organizationId:c.organization}:{})});
  if(["Harvest","Feast","Mart","canteen","restaurant","grocery"].includes(c.audience)){
    const department=({Harvest:"Fresh",Feast:"Kitchen",Mart:"Mart",restaurant:"Kitchen",canteen:"Kitchen",grocery:"Mart"})[c.audience];
    const cats=await Category.distinct("_id",{department});
    const ids=await Product.distinct("_id",{categoryId:{$in:cats}});
    where["items.productId"]={$in:ids.map(String)};
    if(["canteen","restaurant","grocery"].includes(c.audience)){
      const branches=await Branch.distinct("_id",{...(cityBranches?{_id:{$in:cityBranches}}:c.branch?{_id:c.branch,organizationId:c.organization}:{}),
        branchType:c.audience==="canteen"?"OWN":"PARTNER",isActive:true});
      where["store.branchId"]={$in:branches};
    }
  }
  if(c.scope==="global" && c.audience==="eligible")return null;
  return Order.distinct("userId",where);
}
async function campaigns(now){
  if(process.env.PUSH_CAMPAIGNS_ENABLED!=="true")return;
  const c=await Campaign.findOneAndUpdate({state:"scheduled",due:{$lte:now}},
    {$set:{state:"running",started:now},$push:{audit:{action:"running",at:now}}},{sort:{due:1},new:true});
  if(!c)return;
  async function authorized(){
    const user=await User.findOne({_id:c.author,isActive:true}).select("role staffAccessMode").lean();
    const scope=user&&await scopeFor({...user,userId:String(user._id)},c.branch,c.scope==="city"?c.city:null);
    return scope&&scope.scope===c.scope&&String(scope.organization)===String(c.organization)&&scope.city===c.city;
  }
  try{
    if(!await authorized()||+now-c.due>day)throw Error("expired");
    const ids=await recipients(c);
    const query={active:true,expires:{$gt:now},...(ids?{customer:{$in:ids.filter(Boolean)}}:{})};
    let count=0;
    for await(const d of Device.find(query).lean().cursor()){
      if(count++%25===0&&!await authorized())throw Error("revoked");
      await deliver(d,{key:"campaign:"+c._id,title:c.title,message:c.message,image:c.image,url:c.url,topic:c.topic,at:c.due},c,undefined,{authorizeRetry:authorized});
    }
    c.state="completed";
  }catch{c.state="failed";c.reason="Check sender access, audience and provider status."}
  c.finished=new Date();
  c.audit.push({action:c.state,at:c.finished});
  await c.save();
}
function start(){
  if(process.env.PUSH_ENABLED!=="true")return;
  let busy=false,since=new Date(Date.now()-60*minute),lastReminder=0;
  async function tick(){
    if(busy)return;
    busy=true;
    try{
      if(!messaging())throw Error();
      await Promise.all([Device.init(),Attempt.init(),Campaign.init(),Preference.init()]);
      const now=new Date();
      await transactions(since,now);
      since=new Date(+now-minute);
      if(+now-lastReminder>15*minute){await reminders(now);lastReminder=+now}
      await campaigns(now);
      await Campaign.updateMany({state:"running",started:{$lt:new Date(+now-day)}},{$set:{state:"failed",reason:"Interrupted"}});
    }catch{console.warn("Push worker unavailable. Check service configuration.")}
    finally{busy=false}
  }
  void tick();
  setInterval(tick,minute).unref();
}
module.exports={start,scopeFor,messaging,deliver,recipients,campaigns};
