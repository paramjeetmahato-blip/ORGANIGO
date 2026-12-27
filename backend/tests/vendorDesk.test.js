const test=require("node:test");
const assert=require("node:assert/strict");
const mongoose=require("mongoose");
const express=require("express");
const {MongoMemoryReplSet}=require("mongodb-memory-server");
const auth=require("../middleware/auth");
const {capture,amounts,Entry,Transfer}=require("../services/vendorLedger");
const Branch=require("../models/Branch");
const Order=require("../models/Order");
const id=()=>new mongoose.Types.ObjectId();

test("discounted items only, half paise rounded once",()=>{
  assert.deepEqual(amounts({subtotal:110,discount:5,tip:80,delivery:99},1000),{net:105,commission:11,due:94});
  assert.throws(()=>amounts({subtotal:10,discount:11},1000));
  assert.throws(()=>amounts({subtotal:10,discount:1},10001));
});

test("vendor onboarding, branch permissions, frozen terms and payment recording",async t=>{
  const replica=await MongoMemoryReplSet.create({replSet:{count:1,ip:"127.0.0.1"}});
  t.after(async()=>{await mongoose.disconnect();await replica.stop();});
  await mongoose.connect(replica.getUri());
  const owner=id(),agent=id();
  const app=express();
  app.use(express.json());
  const stub=t.mock.method(auth,"protect",(req,res,next)=>{
    const role=req.get("role");
    req.user={role,userId:String(role==="superadmin"?owner:agent)};
    next();
  });
  app.use("/create",require("../routes/storeAdmins"));
  app.use(require("../routes/vendorDesk"));
  stub.mock.restore();
  const server=app.listen(0,"127.0.0.1");
  t.after(()=>server.close());
  await require("node:events").once(server,"listening");
  async function call(path,method="GET",body,status=200,role="superadmin"){
    const res=await fetch("http://127.0.0.1:"+server.address().port+path,{
      method,headers:{role,"content-type":"application/json"},body:JSON.stringify(body)
    });
    const text=await res.text();
    assert.equal(res.status,status,path+" "+text);
    if(status===200)return JSON.parse(text);
  }
  const data={branchName:"Test Bakery",branchCode:"BAKE",organizationId:"new",branchType:"PARTNER",
    city:"Chaibasa",addressLine:"Test Road",state:"Jharkhand",pincode:"833201",phone:"9876543210",
    commission:"12.50",vendorCategory:"BAKERY"};
  await call("/create/partner","POST",{...data,commission:"-1"},400);
  await call("/create/partner","POST",data);
  const [vendor]=(await call("/")).branches;
  assert.equal(vendor.rateBps,1250);
  const path="/"+vendor.id;
  const branch=await Branch.findById(vendor.id);
  const org=branch.organizationId;
  const other=await Branch.create({organizationId:org,branchCode:"OTHER",branchName:"Other",branchType:"PARTNER"});
  const own=await Branch.create({organizationId:org,branchCode:"KITCHEN",branchName:"Kitchen",branchType:"OWN"});
  await require("../models/OrganizationMember").collection.insertOne({userId:agent,organizationId:org,role:"ACCOUNTANT",
    status:"ACTIVE",accessScope:"SELECTED_BRANCHES",branchIds:[branch._id]});
  await call(path,"GET",undefined,200,"admin");
  await call("/"+other._id,"GET",undefined,403,"admin");
  await call(path,"GET",undefined,403,"customer");
  const createOffice=(branchCode,city)=>Branch.create({branchName:branchCode,branchCode,branchType:"FRANCHISE",organizationId:org,address:{city,state:"Jharkhand"}});
  const a=await createOffice("CHA1","Chaibasa");
  const b=await createOffice("CHA2","Chaibasa");
  const c=await createOffice("RNC","Ranchi");
  const Member=require("../models/OrganizationMember");
  await Member.collection.updateOne({userId:agent},{$set:{role:"STORE_MANAGER",branchIds:[a._id]}});
  const network="/network?branch="+a.id;
  const assign="/network/"+vendor.id;
  const read=()=>call(network,"GET",undefined,200,"admin");
  await call("/network?branch="+b.id,"GET",undefined,403,"admin");
  await call("/network?branch="+c.id,"GET",undefined,403,"admin");
  assert.equal((await read()).branches.length,0);
  await call(assign,"PUT",{previous:null,franchiseId:c.id},400);
  await call(assign,"PUT",{previous:null,franchiseId:a.id},403,"admin");
  await call(assign,"PUT",{previous:null,franchiseId:a.id});
  assert.equal((await read()).branches.length,1);
  assert.equal((await read()).branches[0].commissionBps,undefined);
  await call(assign,"PUT",{previous:null,franchiseId:b.id},409);
  await call(assign,"PUT",{previous:a.id,franchiseId:b.id});
  assert.equal((await read()).branches.length,0);
  await call("/applications","POST",{...data,franchiseId:b.id},403,"admin");
  await call("/applications","POST",{...data,city:"Ranchi",franchiseId:a.id},200,"admin");
  await call("/applications","POST",{...data,franchiseId:a.id},409,"admin");
  const [lead]=(await read()).applications;
  assert.equal(lead.city,"Chaibasa");
  const review={...data,branchCode:"CAFE1",franchiseId:a.id,applicationId:lead._id};
  await call("/create/partner","POST",review);
  await call("/create/partner","POST",{...review,branchCode:"CAFE2"},409);
  assert.equal((await read()).branches.length,1);
  assert.equal((await read()).applications.length,0);
  await Member.collection.updateOne({userId:agent},{$set:{role:"ACCOUNTANT",branchIds:[branch._id]}});
  const terms={category:"BAKERY",revision:1,rateBps:2000};
  await call(path,"PUT",terms,403,"admin");
  async function order(b,extra={}){
    const o={_id:id(),orderId:String(id()),store:{branchId:b._id,organizationId:org},
      charges:{subtotal:12000,discount:2000,tip:1500},status:"Delivered",paymentMethod:"Cash on Delivery",
      paidAt:new Date(),paymentStatus:"Paid",...extra};
    await mongoose.connection.transaction(async session=>{
      await Order.collection.insertOne(o,{session});
      await capture(o,session);
    });
    return String(o._id);
  }
  const first=await order(branch);
  await order(own);
  assert.equal(await Entry.countDocuments(),1);
  await call(path,"PUT",terms);
  await call(path,"PUT",terms,409);
  const second=await order(branch);
  const pending=await order(branch,{status:"Packed"});
  const rows=(await call(path)).rows;
  assert.equal(rows.find(r=>r.id===first).due,8750);
  assert.equal(rows.find(r=>r.id===second).due,8000);
  const pay={ids:[first],reference:"TEST123456",total:8750};
  const url=path+"/transfers";
  await call(url,"POST",pay,403,"admin");
  await call(url,"POST",{...pay,ids:[pending],total:8000},409);
  await call(url,"POST",{...pay,total:123},409);
  await call(url,"POST",pay);
  await call(url,"POST",{...pay,reference:"TEST00002"},409);
  await call(url,"POST",{...pay,ids:[second],total:8000},409);
  assert.equal(await Transfer.countDocuments(),1);
  const User=require("../models/User");
  await User.collection.insertOne({_id:agent,role:"admin",phone:"9812345678",isActive:true});
  const member=await Member.findOne({userId:agent});
  const grant=(permissions)=>call("/create/"+member.id+"/permissions","PATCH",{role:"CUSTOM",permissionMode:"CUSTOM",permissions});
  const registration={...data,branchCode:"SECURE",organizationId:String(org),franchiseId:a.id,
    branchName:"East market",vendorCategory:"GENERAL",fixedPaise:1300,latitude:22.55,longitude:85.8,radius:6,
    schedule:{open:"00:00",close:"00:00",closed:false,accept:true,holidays:[],minutes:15},
    profile:{owner:"Test",email:"test@example.com",pickup:"Gate 2",account:"123456789012",holder:"Example",
      ifsc:"TEST0123456",cycle:"Weekly",agreement:"Signed",registration:"TEST-1",docs:{
        registration:{file:"data:application/pdf;base64,"+Buffer.from("%PDF-1.7 test document content").toString("base64")}}}};
  const {branchId}=await call("/create/partner","POST",registration);
  await call("/create/partner","POST",{...registration,branchCode:"REPEAT"},409);
  const profile="/profile/"+branchId;
  const draft=await call(profile);
  assert.equal(draft.status,"Draft");
  assert.equal(draft.profile.last4,"9012");
  assert.ok(!JSON.stringify(draft).includes("123456789012"));
  const raw=await Branch.collection.findOne({_id:new mongoose.Types.ObjectId(branchId)});
  assert.ok(!raw.vendorPrivate.includes("123456789012"));
  const available=require("../config/vendorAvailability");
  assert.equal(available(raw),false);
  const transition=(revision,to,status=200,role="superadmin")=>call(profile,"POST",{action:"STATUS",revision,to},status,role);
  await transition(0,"Active",409);
  await transition(0,"Pending Verification");
  await transition(1,"Under Review");
  await transition(2,"Approved",400);
  await call(profile,"GET",undefined,403,"admin");
  await Member.updateOne({_id:member._id},{$set:{branchIds:[a._id]}});
  await grant(["VENDOR_VIEW","VENDOR_DOCUMENT_VERIFY","VENDOR_CREATE"]);
  await call("/profile/"+vendor.id,"GET",undefined,403,"admin");
  const file=await call(profile,"POST",{action:"DOWNLOAD",revision:2,name:"registration"},200,"admin");
  assert.ok(file.file.startsWith("data:application/pdf"));
  await call(profile,"POST",{action:"VERIFY",revision:2,name:"registration"},200,"admin");
  await transition(3,"Approved",403,"admin");
  await grant(["VIEW_REPORTS"]);
  await call(profile,"GET",undefined,403,"admin");
  await call("/applications","POST",{...data,franchiseId:a.id},403,"admin");
  await transition(3,"Approved");
  await transition(4,"Active");
  const active=await Branch.findById(branchId).select("+vendorSchedule").lean();
  assert.equal(available(active),true);
  const fixed=await order(active);
  assert.equal((await Entry.findById(fixed)).due,8700);
  await transition(5,"Suspended");
  assert.equal(available(await Branch.findById(branchId)),false);
  assert.equal(await Order.countDocuments({_id:fixed}),1);
  await transition(6,"Active");
  const history=(await call(profile)).history;
  assert.ok(history.some(h=>h.action==="VERIFY"));
  assert.ok(!JSON.stringify(history).includes("123456789012"));
  assert.equal((await call(path)).rows.find(r=>r.id===first).state,"Recorded");
});
