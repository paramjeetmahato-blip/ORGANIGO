const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const crypto = require("node:crypto");
const express = require("express");

const User = require("../models/User");
const stores = require("../routes/storeAdmins");
const riders = require("../routes/riders");
const products = require("../routes/products");
const commerce = require("../routes/commerce");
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

test("Own, franchise and partner stores, delivery activation, manager and rider permissions on a disposable replica set", {skip: !uri}, async t => {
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
  app.use("/products",products);
  app.use("/commerce",commerce);
  const server = app.listen(0,"127.0.0.1");
  await new Promise(resolve=>server.once("listening",resolve));
  t.after(()=>server.close());
  const call = async (user,path,body,method="POST",headers={}) => {
    const portal = user.role === "superadmin"
      ? "super-admin"
      : user.role === "admin" ? "operations" : undefined;

    const sid = portal
      ? await require("../utils/adminSessionService")
          .createAdminSession(user, {}, portal)
      : undefined;

    const token=require("../utils/loginToken")
      .createLoginToken(user,process.env.JWT_SECRET,sid,portal);
    const response = await fetch("http://127.0.0.1:"+server.address().port+path,{
      method, headers:{...headers,Authorization:"Bearer "+token,"Content-Type":"application/json"},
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
  for (const branchType of ["OWN","FRANCHISE"]) {
    const result=await call(owner,"/stores/partner",{...partner,branchType,
      branchCode:branchType+"_01",branchName:"Test "+branchType});
    assert.equal(result.status,200,result.message);
  }
  const options=await call(owner,"/stores/options",undefined,"GET");
  assert.deepEqual(options.stores.map(s=>s.branchType).sort(),["FRANCHISE","OWN","PARTNER","PARTNER"]);
  assert.equal(options.admins.length,0);
  const zone={enabled:true,latitude:22.55,longitude:85.8,radius:5};
  const delivery="/stores/"+first.branchId+"/delivery";
  assert.equal((await call(owner,delivery,zone,"PATCH")).status,400);
  const totp = require("../config/adminTotp");
  t.mock.method(totp,"verify",()=>123);
  const added = await call(owner,"/stores",{name:"Test manager",phone:"9000000002",password,
    branchId:first.branchId,secret:"A".repeat(32),otp:"123456"});
  assert.equal(added.status,200,added.message);
  const manager = await User.findById(added.userId).select("+adminTotp");
  assert.ok(manager.adminTotp);
  assert.equal((await call(manager,delivery,zone,"PATCH")).status,403);
  const enabled=await call(owner,delivery,zone,"PATCH");
  assert.equal(enabled.status,200,enabled.message);
  const after=await call(owner,"/stores/options",undefined,"GET");
  assert.equal(after.admins.length,1);
  assert.deepEqual(after.stores.filter(s=>s.marketplaceEnabled).map(s=>s._id),[first.branchId]);
  assert.equal((await call(manager,"/stores/partner",partner)).status,403);
  const rider = {name:"Test rider",phone:"9000000003",password,vehicleType:"CYCLE",branchId:other.branchId};
  assert.equal((await call(manager,"/riders",rider)).status,403);
  assert.equal((await call(owner,"/riders",rider)).status,403);
  const second = await call(owner,"/stores",{name:"Other manager",phone:"9000000005",password,
    branchId:other.branchId,secret:"B".repeat(32),otp:"123456"});
  assert.equal(second.status,200,second.message);
  const otherManager = await User.findById(second.userId);
  const fruit=await require("../models/Category").create({name:"Fruit",slug:"fruit"});
  const item = {name:"Store apple",categoryId:fruit._id,category:"Fruit",price:80,stock:6,unit:"1 kg"};
  const here = {"X-Store-Id":first.branchId};
  const there = {"X-Store-Id":other.branchId};
  assert.equal((await call(owner,"/products",item,"POST",here)).status,403);
  assert.equal((await call(manager,"/products",item,"POST",there)).status,403);
  const created = await call(manager,"/products",item,"POST",here);
  assert.equal(created.status,201,created.message);
  const productPath="/products/"+created.product._id;
  const localList=await call(manager,"/products/admin/all",undefined,"GET",here);
  assert.equal(localList.products[0].stock,6);
  assert.equal((await call(otherManager,"/products/admin/all",undefined,"GET",there)).count,0);
  assert.equal((await call(otherManager,productPath,item,"PUT",there)).status,404);
  assert.equal((await call(otherManager,productPath,undefined,"DELETE",there)).status,404);
  assert.equal((await call(otherManager,"/commerce/"+first.branchId+"/rates",undefined,"GET")).status,403);
  const overview="/commerce/"+first.branchId+"/rates/overview";
  assert.equal((await call(otherManager,overview,undefined,"GET")).status,403);
  const before=await call(manager,overview,undefined,"GET");
  assert.equal(before.enabled,true);
  assert.equal(before.inventory.total,0);
  assert.equal(before.inventory.low,0);
  assert.equal(created.product.reviewState,"PENDING");
  assert.equal((await call(manager,productPath,item,"PUT",here)).status,404);
  const approval=await call(owner,"/products/master/"+created.product._id+"/review",
    {updatedAt:created.product.updatedAt,action:"approve"},"PATCH");
  assert.equal(approval.status,200,approval.message);
  assert.equal((await call(manager,overview,undefined,"GET")).inventory.total,1);
  const rate="/commerce/"+first.branchId+"/rates/"+created.product._id;
  const snapshot=await call(manager,rate,undefined,"GET");
  assert.equal(snapshot.quantity,6);
  const update={revision:snapshot.revision,quantity:3,purchasePaise:4000,mrpPaise:9000,sellingPaise:8000};
  assert.equal((await call(otherManager,rate,update,"PUT")).status,403);
  const updated=await call(manager,rate,update,"PUT");
  assert.equal(updated.status,200,updated.message);
  const overviewAfter=await call(manager,overview,undefined,"GET");
  assert.equal(overviewAfter.inventory.low,1);
  assert.equal(overviewAfter.alerts[0].quantityOnHand,3);
  assert.equal((await call(manager,rate,update,"PUT")).status,400);
  const registered = await call(otherManager,"/riders",rider);
  assert.equal(registered.status,201,registered.message);
  const path = "/riders/"+registered.profileId+"/status";
  assert.equal((await call(manager,path,{accountStatus:"ACTIVE"},"PATCH")).status,403);
  assert.equal((await call(owner,path,{accountStatus:"ACTIVE"},"PATCH")).status,200);
  const local = await call(manager,"/riders",{...rider,phone:"9000000004",branchId:first.branchId});
  assert.equal(local.status,201,local.message);
});
