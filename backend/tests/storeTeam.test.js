const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const crypto = require("node:crypto");
const express = require("express");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const stores = require("../routes/storeAdmins");
const riders = require("../routes/riders");
const uri = process.env.COMMERCE_TEST_URI;

test("Partner creation requires Super Admin and validates the address", async () => {
  let status;
  const res = {status(n){status=n;return this;},json(body){return body;}};
  const auth = stores.stack.filter(layer => !layer.route).at(1).handle;
  auth({user:{role:"admin"}}, res, () => assert.fail("unexpected access"));
  assert.equal(status,403);
  await stores.stack.find(layer => layer.route?.path === "/partner").route.stack[0].handle({body:{}},res);
  assert.equal(status,400);
});

test("Partner, manager and rider permissions on a disposable replica set", {skip: !uri}, async t => {
  assert.match(uri,/^mongodb:\/\/127\.0\.0\.1:\d+\/?(?:\?replicaSet=[a-zA-Z0-9_-]+)?$/);
  process.env.JWT_SECRET = crypto.randomBytes(32).toString("hex");
  const dbName = "team_test_" + new mongoose.Types.ObjectId();
  await mongoose.connect(uri,{dbName});
  t.after(async () => {
    try { if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase(); }
    finally { await mongoose.disconnect(); }
  });
  await Promise.all(Object.values(mongoose.models).map(model => model.init()));
  const app = express();
  app.use(express.json());
  app.use("/stores",stores);
  app.use("/riders",riders);
  const server = app.listen(0,"127.0.0.1");
  await new Promise(resolve=>server.once("listening",resolve));
  t.after(()=>server.close());
  const call = async (user,path,body,method="POST") => {
    const token = jwt.sign({userId:user._id,role:user.role},process.env.JWT_SECRET);
    const response = await fetch("http://127.0.0.1:"+server.address().port+path,{
      method, headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},
      body:JSON.stringify(body)
    });
    return {status:response.status,...await response.json()};
  };
  const password = crypto.randomBytes(16).toString("hex");
  const owner = await User.create({name:"Test owner",phone:"9000000000",role:"superadmin",password,isActive:true});
  const partner = {organizationId:"new",branchName:"Test partner",branchCode:"STORE01",phone:"9000000001",
    addressLine:"Station Road",city:"Chaibasa",state:"Jharkhand",pincode:"833201"};
  const first = await call(owner,"/stores/partner",partner);
  assert.equal(first.status,200,first.message);
  const other = await call(owner,"/stores/partner",{...partner,branchCode:"STORE02"});
  assert.equal(other.status,200,other.message);
  const totp = require("../config/adminTotp");
  t.mock.method(totp,"verify",()=>123);
  const added = await call(owner,"/stores",{name:"Test manager",phone:"9000000002",password,
    branchId:first.branchId,secret:"A".repeat(32),otp:"123456"});
  assert.equal(added.status,200,added.message);
  const manager = await User.findById(added.userId).select("+adminTotp");
  assert.ok(manager.adminTotp);
  assert.equal((await call(manager,"/stores/partner",partner)).status,403);
  const rider = {name:"Test rider",phone:"9000000003",password,vehicleType:"CYCLE",branchId:other.branchId};
  assert.equal((await call(manager,"/riders",rider)).status,403);
  assert.equal((await call(owner,"/riders",rider)).status,403);
  const second = await call(owner,"/stores",{name:"Other manager",phone:"9000000005",password,
    branchId:other.branchId,secret:"B".repeat(32),otp:"123456"});
  assert.equal(second.status,200,second.message);
  const otherManager = await User.findById(second.userId);
  const registered = await call(otherManager,"/riders",rider);
  assert.equal(registered.status,201,registered.message);
  const path = "/riders/"+registered.profileId+"/status";
  assert.equal((await call(manager,path,{accountStatus:"ACTIVE"},"PATCH")).status,403);
  assert.equal((await call(owner,path,{accountStatus:"ACTIVE"},"PATCH")).status,200);
  const local = await call(manager,"/riders",{...rider,phone:"9000000004",branchId:first.branchId});
  assert.equal(local.status,201,local.message);
});
