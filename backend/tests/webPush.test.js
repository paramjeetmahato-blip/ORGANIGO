const test=require("node:test"),assert=require("node:assert/strict");
const {randomUUID,randomBytes}=require("node:crypto");
const {readFileSync}=require("node:fs"),vm=require("node:vm");
const {content,orderEvents,seal,open,promotionUpdate}=require("../utils/pushPolicy");
const {Device,Preference,Attempt}=require("../models/WebPush");
const User=require("../models/User"),Order=require("../models/Order"),Branch=require("../models/Branch");
const worker=require("../utils/pushWorker");
const payload={title:"New",message:"Fresh arrivals",topic:"products",url:"/shop",audience:"eligible",confirm:true,requestId:randomUUID()};
test("campaign needs consent category, explicit confirmation, safe targets and finite schedule",()=>{
 assert.equal(content(payload).url,"/shop");
 for(const bad of [{topic:"orders"},{url:"//evil.test"},{url:"/admin"},{image:"https://evil.test/a.png"},{confirm:false},{message:"1234567890"},{audience:"customer"},{due:"invalid"},{due:"2001-01-01"}])
 assert.throws(()=>content({...payload,...bad}));
});
test("payment pending does not announce placement and order keys are stable",()=>{
 assert.deepEqual(orderEvents({status:"Awaiting Payment",updatedAt:new Date()}),[]);
 const now=new Date(),rows=["Order Placed","Confirmed","Preparing","Packed","Out for Delivery","Delivered","Cancelled"].map(status=>({status,updatedAt:now}));
 const o={_id:"private",status:"Delivered",statusHistory:rows,riderAssignedAt:now,riderId:"r",refundStatus:"paid",updatedAt:now};
 assert.equal(orderEvents(o).length,9);
 assert.deepEqual(orderEvents(o),orderEvents(o));
 assert.ok(orderEvents(o).every(e=>!e.message.includes(o._id)));
});
test("operations cannot target whole platform or city",async()=>{
 for(const role of ["admin","customer","rider"]){
   assert.equal(await worker.scopeFor({role}),null);
   assert.equal(await worker.scopeFor({role},null,"Chaibasa"),null);
 }
 assert.equal((await worker.scopeFor({role:"superadmin"})).scope,"global");
});
test("city and branch segments remain isolated even for one customer",async t=>{
 t.mock.method(Branch,"distinct",async(k,q)=>{assert.equal(q["address.city"],"Chaibasa");return ["A"]});
 t.mock.method(Order,"distinct",async(k,q)=>q);
 const city=await worker.recipients({scope:"city",city:"Chaibasa",audience:"eligible"});
 assert.deepEqual(city["store.branchId"],{$in:["A"]});
 const branch=await worker.recipients({branch:"B",organization:"own",customer:"buyer",audience:"customer"});
 assert.deepEqual(branch,{"store.branchId":"B","store.organizationId":"own",status:"Delivered",userId:"buyer"});
});
test("device encryption, opt-out, multiple devices, duplicate suppression and invalidation with fake FCM",async t=>{
 process.env.PUSH_ENABLED="true";
 process.env.PUSH_TOKEN_KEY=randomBytes(32).toString("hex");
 let calls=0,consent=false,disabled,attempt;
 const fake={send:async()=>{calls++;if(calls===2)throw Object.assign(Error(),{code:"messaging/registration-token-not-registered"})}};
 const d={_id:"one",marker:"bound",customer:"c",tokenHash:"h",secret:seal("test")};
 assert.equal(open(d.secret),"test");assert.notEqual(d.secret,"test");
 t.mock.method(Device,"findOne",()=>({select:()=>({lean:async()=>d})}));
 t.mock.method(User,"exists",async()=>true);
 t.mock.method(Preference,"exists",async()=>consent);
 t.mock.method(Device,"updateOne",async q=>{disabled=q});
 const keys=new Set();
 t.mock.method(Attempt,"create",async row=>{
   const key=row.device+row.eventKey;
   if(keys.has(key))throw Object.assign(Error(),{code:11000});
   keys.add(key);attempt={...row,save:async()=>{}};return attempt;
 });
 const e={key:"order:1:Packed",topic:"orders",at:new Date()};
 await worker.deliver(d,e,null,fake);assert.equal(calls,0);
 consent=true;
 await worker.deliver(d,e,null,fake);await worker.deliver(d,e,null,fake);
 assert.equal(calls,1);assert.equal(attempt.status,"accepted");
 await worker.deliver({...d,_id:"two"},e,null,fake);
 assert.equal(calls,2);assert.equal(attempt.status,"failed");assert.equal(disabled.tokenHash,"h");
});
test("worker displays bound pushes without an open tab and restricts click navigation",async()=>{
 const listeners={},shown=[],urls=[];
 const self={registration:{showNotification:(...x)=>shown.push(x)},clients:{openWindow:u=>urls.push(u)},location:{origin:"https://shop.test"},addEventListener:(key,fn)=>{listeners[key]=fn}};
 const caches={open:async()=>({match:async()=>({text:async()=>"current"})})};
 vm.runInNewContext(readFileSync(require.resolve("../../public/organigo-push.js"),"utf8"),{self,caches,URL});
 for(const marker of ["old","current"])await listeners.push({data:{json:()=>({data:{marker,title:"Test",message:"Update",url:"//evil.test"}})},waitUntil:p=>p});
 assert.equal(shown.length,1);
 listeners.notificationclick({notification:{close(){},data:shown[0][1].data},waitUntil(){}});
 assert.deepEqual(urls,["https://shop.test/shop"]);
});

test("scheduled dispatch atomically claims only due work and fails closed after access revocation",async t=>{
 const {Campaign}=require("../models/WebPush");
 process.env.PUSH_CAMPAIGNS_ENABLED="true";
 const now=new Date(), campaign={author:"a",due:now,scope:"global",organization:null,city:"",audit:[],save:async()=>{}};
 t.mock.method(Campaign,"findOneAndUpdate",async(q,u)=>{
   assert.equal(q.state,"scheduled");assert.equal(q.due.$lte,now);assert.equal(u.$set.state,"running");return campaign;
 });
 t.mock.method(User,"findOne",()=>({select:()=>({lean:async()=>null})}));
 await worker.campaigns(now);
 assert.equal(campaign.state,"failed");assert.equal(campaign.audit[0].action,"failed");
});
test("push grants are explicit and unavailable to packing staff",()=>{
 const {getEffectivePermissions}=require("../config/organizationPermissions");
 const member={role:"STORE_MANAGER",status:"ACTIVE",permissionMode:"CUSTOM",permissions:["SEND_PUSH"]};
 assert.ok(getEffectivePermissions(member).includes("SEND_PUSH"));
 for(const role of ["PACKING_STAFF","OWNER"])assert.ok(!getEffectivePermissions({...member,role}).includes("SEND_PUSH"));
 assert.ok(!getEffectivePermissions({...member,status:"INACTIVE"}).includes("SEND_PUSH"));
});

test("combined promotional consent is explicit and never changes transactional topics",()=>{
 assert.deepEqual(promotionUpdate({enabled:true}),{offers:true,products:true,canteen:true});
 assert.deepEqual(promotionUpdate({enabled:false}),{offers:false,products:false,canteen:false});
 for(const body of [{},{enabled:"true"},{enabled:true,orders:false},{enabled:false,customer:"other"},null,[]])
   assert.throws(()=>promotionUpdate(body),{status:400});
});

test("temporary FCM rejection retries once with the same tag after checking consent",async t=>{
 process.env.PUSH_TOKEN_KEY=randomBytes(32).toString("hex");
 const d={_id:"one",marker:"bound",customer:"c",tokenHash:"h",secret:seal("test")};
 let calls=0,claims=0,attempt,tags=[];
 t.mock.method(Device,"findOne",()=>({select:()=>({lean:async()=>d})}));
 t.mock.method(Device,"exists",async()=>true);
 t.mock.method(User,"exists",async()=>true);
 t.mock.method(Preference,"exists",async()=>true);
 t.mock.method(Attempt,"create",async row=>{claims++;attempt={...row,save:async()=>{}};return attempt});
 const fake={send:async payload=>{tags.push(payload.data.tag);if(++calls===1)throw Object.assign(Error(),{code:"messaging/server-unavailable"})}};
 await worker.deliver(d,{key:"order:1:Packed",topic:"orders",at:new Date()},null,fake,{wait:async()=>{}});
 assert.equal(calls,2);assert.equal(claims,1);assert.equal(tags[0],tags[1]);assert.equal(attempt.status,"accepted");
});
