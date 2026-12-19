const test=require("node:test");
const assert=require("node:assert/strict");
const express=require("express");
const auth=require("../middleware/auth");
const Thread=require("../models/SupportThread");

test("support scopes requests by customer, validates input and restricts replies",async t=>{
  const id="123456789012345678901234";
  const app=express();
  app.use(express.json());
  const stub=t.mock.method(auth,"protect",(req,res,next)=>{
    req.user={role:req.get("role"),userId:id};
    next();
  });
  app.use(require("../routes/support"));
  stub.mock.restore();
  const update=t.mock.method(Thread,"findOneAndUpdate",()=>({select:()=>({lean:()=>({messages:[],waiting:true})})}));
  const server=app.listen(0,"127.0.0.1");
  t.after(()=>server.close());
  await new Promise(resolve=>server.once("listening",resolve));
  const post=async(role,path,text)=> (await fetch("http://127.0.0.1:"+server.address().port+"/"+path,{
    method:"POST",headers:{role,"content-type":"application/json"},body:JSON.stringify({text})
  })).status;
  assert.equal(await post("customer",id,"test"),403);
  assert.equal(await post("admin","mine","test"),403);
  assert.equal(await post("customer","mine",{}),400);
  assert.equal(await post("customer","mine","x".repeat(601)),400);
  assert.equal(await post("customer","mine","hello"),200);
  assert.deepEqual(update.mock.calls[0].arguments[0],{customer:id});
  assert.equal(await post("superadmin",id,"reply"),200);
  assert.deepEqual(update.mock.calls[1].arguments[0],{_id:id});
  assert.equal(update.mock.calls[1].arguments[2].upsert,false);
});
