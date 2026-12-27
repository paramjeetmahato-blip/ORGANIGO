const test=require("node:test");
const assert=require("node:assert/strict");
const mongoose=require("mongoose");
const {MongoMemoryReplSet}=require("mongodb-memory-server");
const router=require("../routes/ownerCustomers");
const User=require("../models/User");
const Session=require("../models/CustomerSession");
const Order=require("../models/Order");
const Audit=require("../models/SecurityAudit");

test("customer directory rejects anonymous requests",async t=>{
  const app=require("express")();
  app.use(router);
  const server=app.listen(0,"127.0.0.1");
  t.after(()=>server.close());
  await require("node:events").once(server,"listening");
  const response=await fetch("http://127.0.0.1:"+server.address().port+"/");
  assert.equal(response.status,401);
});

test("customer privacy, session revocation and audited status transitions",async t=>{
  const replica=await MongoMemoryReplSet.create({replSet:{count:1,ip:"127.0.0.1"}});
  t.after(async()=>{await mongoose.disconnect();await replica.stop();});
  await mongoose.connect(replica.getUri());
  const id=new mongoose.Types.ObjectId(), staff=new mongoose.Types.ObjectId();
  await User.collection.insertMany([
    {_id:id,name:"Test",role:"customer",phone:"9876543210",isActive:true},
    {_id:staff,name:"Manager",role:"admin",phone:"9876543211",isActive:true}
  ]);
  await Session.collection.insertOne({userId:id,revokedAt:null});
  await Order.collection.insertOne({userId:id,orderId:"A",address:"private"});
  async function call(path,body={},target=id,query={}){
    const handler=router.stack.find(l=>l.route?.path===path).route.stack.at(-1).handle;
    const res={code:200,status(code){this.code=code;return this;},json(data){this.data=data;}};
    await handler({params:{id:String(target)},body,query,user:{userId:String(staff)},headers:{},get:()=>""},res);
    return res;
  }
  const rows=(await call("/")).data.customers;
  assert.equal(rows.length,1);
  assert.equal(rows[0].last4,"3210");
  assert.equal(rows[0].phone,undefined);
  assert.equal((await call("/",{},id,{q:".*"})).data.customers.length,0);
  const orders=(await call("/:id/orders")).data.orders;
  assert.equal(orders.length,1);
  assert.equal(orders[0].address,undefined);
  const path="/:id/status";
  assert.equal((await call(path,{active:false},staff)).code,409);
  assert.equal((await call(path,{active:false})).code,200);
  assert.ok((await Session.collection.findOne({userId:id})).revokedAt);
  assert.equal((await call(path,{active:false})).code,409);
  assert.equal((await call(path,{active:true})).code,200);
  assert.equal(await Audit.countDocuments({targetId:id}),2);
});
