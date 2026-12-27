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
  assert.equal((await call(path)).rows.find(r=>r.id===first).state,"Recorded");
});
