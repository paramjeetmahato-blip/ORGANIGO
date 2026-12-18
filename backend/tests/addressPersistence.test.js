const test=require("node:test");
const assert=require("node:assert/strict");
const mongoose=require("mongoose");
const crypto=require("node:crypto");
const express=require("express");
const jwt=require("jsonwebtoken");
const User=require("../models/User");
const addresses=require("../routes/Addresses");
const uri=process.env.COMMERCE_TEST_URI;

test("Customer delivery choice survives reload and a new login, with account isolation", {skip:!uri}, async t=>{
  assert.match(uri,/^mongodb:\/\/127\.0\.0\.1:\d+\/?(?:\?replicaSet=[a-zA-Z0-9_-]+)?$/);
  process.env.JWT_SECRET=crypto.randomBytes(32).toString("hex");
  const dbName="address_test_"+new mongoose.Types.ObjectId();
  await mongoose.connect(uri,{dbName});
  t.after(async()=>{
    try { if (User.db.name===dbName) await User.db.dropDatabase(); }
    finally { await mongoose.disconnect(); }
  });
  const app=express();
  app.use(express.json());
  app.use("/addresses",addresses);
  const server=app.listen(0,"127.0.0.1");
  await new Promise(resolve=>server.once("listening",resolve));
  t.after(()=>server.close());
  const make=phone=>User.create({phone,name:"Customer",role:"customer",isActive:true,password:crypto.randomBytes(16).toString("hex")});
  const customer=await make("9000000001");
  const other=await make("9000000002");
  async function request(path="",method="GET",body,user=customer){
    const token=jwt.sign({userId:user._id,role:"customer",jti:crypto.randomUUID()},process.env.JWT_SECRET);
    const response=await fetch("http://127.0.0.1:"+server.address().port+"/addresses"+path,{
      method,headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify(body)
    });
    const data=await response.json();
    assert.equal(response.ok,true,data.message);
    return data;
  }
  const details={fullName:"Customer",houseNo:"4",area:"Station Road",city:"Chaibasa",state:"Jharkhand",pincode:"833201",latitude:22.55,longitude:85.8};
  const first=await request("","POST",details);
  const second=await request("","POST",{...details,label:"Work",selectForDelivery:true});
  assert.notEqual(first.selectedAddressId,second.selectedAddressId);
  assert.equal((await request()).selectedAddress.label,"Work");
  await request("/"+first.selectedAddressId,"PUT",{...details,houseNo:"11",selectForDelivery:true});
  const restored=await request();
  assert.equal(restored.selectedAddress.houseNo,"11");
  assert.equal(restored.selectedAddress.latitude,22.55);
  assert.equal((await request("","GET",undefined,other)).addresses.length,0);
  await request("/"+second.selectedAddressId+"/default","PATCH");
  assert.equal((await request()).selectedAddressId,second.selectedAddressId);
  await User.updateOne({_id:customer._id},{$set:{selectedAddressId:null}});
  assert.equal((await request()).selectedAddressId,second.selectedAddressId);
});
