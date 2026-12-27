const test=require("node:test");
const assert=require("node:assert/strict");
const express=require("express");
const mongoose=require("mongoose");
const {MongoMemoryReplSet}=require("mongodb-memory-server");
const auth=require("../middleware/auth");
const {DEFAULT_RATES}=require("../config/riderEarnings");
const id=()=>new mongoose.Types.ObjectId();

test("branch support isolation, escalations and verified delivery bonuses",async t=>{
  const replica=await MongoMemoryReplSet.create({replSet:{count:1,ip:"127.0.0.1"}});
  t.after(async()=>{await mongoose.disconnect();await replica.stop();});
  await mongoose.connect(replica.getUri());
  const org=id(), branch=id(), other=id(), customer=id(), agent=id(), owner=id(), rider=id();
  const order=id();
  await require("../models/Organization").collection.insertOne({_id:org,isActive:true,approvalStatus:"APPROVED"});
  await require("../models/Branch").collection.insertMany([branch,other].map(_id=>({_id,branchCode:String(_id),organizationId:org,isActive:true})));
  const Member=require("../models/OrganizationMember");
  await Member.collection.insertOne({userId:agent,organizationId:org,role:"CUSTOMER_SUPPORT",status:"ACTIVE",accessScope:"SELECTED_BRANCHES",branchIds:[other]});
  const store={organizationId:org,branchId:branch,name:"Test"};
  await require("../models/Order").collection.insertOne({_id:order,userId:customer,store,orderId:"T1"});
  const app=express();
  app.use(express.json());
  const stub=t.mock.method(auth,"protect",(req,res,next)=>{
    req.user={role:req.get("role"),userId:req.get("uid")};
    next();
  });
  app.use("/tickets",require("../routes/orderSupport"));
  app.use("/finance",require("../routes/riderFinance"));
  stub.mock.restore();
  const server=app.listen(0,"127.0.0.1");
  t.after(()=>server.close());
  await require("node:events").once(server,"listening");
  async function call(role,uid,path,body,status=200){
    const res=await fetch("http://127.0.0.1:"+server.address().port+path,{
      method:!body?"GET":path.startsWith("/finance")?"PUT":"POST",
      headers:{role,uid:String(uid),"content-type":"application/json"},body:JSON.stringify(body)
    });
    const text=await res.text();
    assert.equal(res.status,status,path+" "+text);
    if(status===200)return JSON.parse(text);
  }
  const chat="/tickets/"+order;
  await call("customer",id(),chat,{text:"wrong"},404);
  await call("customer",customer,chat,{text:"help"});
  const inbox="/tickets/inbox";
  const key="/tickets/"+(await call("superadmin",owner,inbox)).rows[0]._id;
  assert.equal((await call("admin",agent,inbox)).rows.length,0);
  await call("admin",agent,key,undefined,404);
  await call("admin",agent,key,{action:"claim"},409);
  await Member.collection.updateOne({userId:agent},{$set:{branchIds:[branch]}});
  await call("admin",agent,key,{action:"claim"});
  await call("admin",agent,key,{text:"checking"});
  await call("admin",agent,key,{action:"escalate"});
  await call("admin",agent,key,{action:"claim"},409);
  await call("superadmin",owner,key,{action:"claim"});
  await call("superadmin",owner,key,{action:"resolve"});
  const reopened=await call("customer",customer,chat,{text:"follow up"});
  assert.equal(reopened.state,"open");
  assert.equal(reopened.messages.length,3);
  assert.equal(reopened.messages[1].actor,undefined);
  const path="/finance/"+branch+"/rates";
  const rates={...DEFAULT_RATES,perDropPaise:500,dailyTarget:2,targetBonusPaise:3000};
  await call("admin",agent,path,{rates,revision:0},403);
  await call("superadmin",owner,path,{rates:{...rates,dailyTarget:-1},revision:0},400);
  await call("superadmin",owner,path,{rates,revision:0});
  await Member.collection.updateOne({userId:agent},{$set:{permissions:["MANAGE_ACCOUNTS"]}});
  await call("admin",agent,path,{rates:{...rates,perDropPaise:123},revision:1},403);
  await call("superadmin",owner,path,{rates,revision:0},409);
  const finance=require("../services/riderFinance");
  await require("../models/RiderEarning").init();
  const credit=(_id,at)=>mongoose.connection.transaction(session=>finance.creditDelivery({
    _id,store,riderId:rider,total:100,charges:{tip:100}
  },rider,new Date(at),session));
  const today="2026-01-01T18:29:00Z";
  await credit(order,today);
  await assert.rejects(credit(order,today),{code:11000});
  await credit(id(),today);
  await credit(id(),today);
  await credit(id(),"2026-01-01T18:31:00Z");
  const wallet=await require("../models/RiderWallet").findOne({riderId:rider});
  assert.equal(wallet.availablePaise,4*2600+3000);
});