const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const mongoose = require("mongoose");
const crypto = require("node:crypto");
const Organization = require("../models/Organization");
const SecurityAudit = require("../models/SecurityAudit");
const setup = require("../routes/companySetup");

test("Platform company setup", async t => {
  const uri=process.env.COMMERCE_TEST_URI;
  assert.match(uri||"",/^mongodb:\/\/127\.0\.0\.1:\d+\/\?replicaSet=[a-zA-Z0-9_-]+$/);
  await mongoose.connect(uri,{dbName:"company_setup_"+new mongoose.Types.ObjectId()});
  t.after(()=>mongoose.disconnect());
  await Promise.all([Organization.init(),SecurityAudit.init()]);
  const app=express();
  app.use(express.json());
  const userId=new mongoose.Types.ObjectId().toString();
  app.use((req,res,next)=>{
    if(req.headers.role)req.user={role:req.headers.role,portal:req.headers.portal,userId};
    next();
  });
  app.use(setup);
  const server=await new Promise(resolve=>{
    const instance=app.listen(0,"127.0.0.1",()=>resolve(instance));
  });
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const call=(body,role="superadmin",portal="super-admin")=>fetch("http://127.0.0.1:"+server.address().port,{
    headers:{role,portal,"Content-Type":"application/json"},
    method:body?"PUT":"GET",body:body?JSON.stringify(body):undefined
  });
  const draft={action:"draft",version:0,invoicePrefix:"INV",
    profile:{businessName:"Test shop",businessType:"GROCERY"},
    documents:{registration:false,bank:false,food:false,tax:false},privateFields:{}};
  const create={...draft,version:1,action:"create",profile:{...draft.profile,phone:"9000000001",
    address:{addressLine:"Test road",city:"Chaibasa",district:"West Singhbhum",state:"Jharkhand",pincode:"833201"}}};
  const key=crypto.randomBytes(32).toString("hex");
  const original=process.env.COMPANY_SETTINGS_KEY;
  t.after(()=>{if(original===undefined)delete process.env.COMPANY_SETTINGS_KEY;else process.env.COMPANY_SETTINGS_KEY=original;});
  delete process.env.COMPANY_SETTINGS_KEY;
  await t.test("Reject wrong roles and portal",async()=>{
    for(const role of ["","admin","customer","rider"])assert.equal((await call(draft,role)).status,403);
    assert.equal((await call(null,"superadmin","operations")).status,403);
  });
  await t.test("Reject protected fields and incomplete creation",async()=>{
    assert.equal((await call({...draft,profile:{...draft.profile,ownerId:userId}})).status,400);
    assert.equal((await call({...draft,action:"create"})).status,400);
    assert.equal((await call({...draft,approvalStatus:"APPROVED"})).status,400);
  });
  await t.test("No plaintext fallback without encryption key",async()=>{
    assert.equal((await call({...draft,privateFields:{pan:"ABCDE1234F"}})).status,503);
  });
  await t.test("Draft persists separately and rejects stale saves",async()=>{
    assert.equal((await call(draft)).status,200);
    const r=await call();
    assert.equal(r.headers.get("cache-control"),"no-store");
    assert.equal((await r.json()).profile.businessName,"Test shop");
    assert.equal(await Organization.countDocuments(),0);
    assert.equal((await call(draft)).status,409);
  });
  process.env.COMPANY_SETTINGS_KEY=key;
  await t.test("Rollback on audit failure",async sub=>{
    sub.mock.method(SecurityAudit,"create",async()=>{throw Error("audit unavailable");});
    assert.equal((await call(create)).status,503);
    assert.equal(await Organization.countDocuments(),0);
    assert.equal((await (await call()).json()).version,1);
  });
  await t.test("Concurrent creation has one pending inactive company",async()=>{
    const result=await Promise.all([call(create),call(create)]);
    assert.deepEqual(result.map(x=>x.status).sort(),[201,409]);
    assert.equal(await Organization.countDocuments(),1);
    const org=await Organization.findOne();
    assert.equal(org.approvalStatus,"PENDING");
    assert.equal(org.isActive,false);
    assert.equal(org.ownerId,null);
    assert.equal(org.address.city,"Chaibasa");
    assert.equal(await SecurityAudit.countDocuments({event:"COMPANY_CREATED"}),1);
    assert.equal((await call({...create,version:2})).status,409);
  });
  const settings={...draft,profile:undefined,version:2,action:"settings"};
  await t.test("Reject invalid registration and unmatched bank details",async()=>{
    assert.equal((await call({...settings,privateFields:{pan:"invalid"}})).status,400);
    assert.equal((await call({...settings,privateFields:{account:"123456789012"}})).status,400);
  });
  await t.test("Private fields stay encrypted and responses masked",async()=>{
    const pan="ABCDE1234F";
    const r=await call({...settings,privateFields:{pan}});
    assert.equal(r.status,200);
    const data=await r.json();
    assert.ok(data.masks.pan.endsWith("234F"));
    assert.ok(!JSON.stringify(data).includes(pan));
    const row=await mongoose.connection.db.collection("companysettings").findOne({});
    assert.ok(!JSON.stringify(row).includes(pan));
    assert.equal((await call({...settings,version:3})).status,200);
    assert.equal((await (await call()).json()).masks.pan,data.masks.pan);
    process.env.COMPANY_SETTINGS_KEY=crypto.randomBytes(32).toString("hex");
    assert.equal((await call()).status,503);
  });
});
