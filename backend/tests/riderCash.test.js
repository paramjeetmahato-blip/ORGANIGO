const test = require("node:test");
const assert = require("node:assert/strict");
const Order = require("../models/Order");
const Rider = require("../models/RiderProfile");
const router = require("../routes/Order");
const handler = router.stack.find(layer => layer.route?.path === "/rider/:orderId/status").route.stack.at(-1).handle;
const userId = "a".repeat(24);
const store = {organizationId:"b".repeat(24), branchId:"c".repeat(24)};
const confirmed = {cashReceived:true, amountPaise:8950};

async function delivery(t, body, overrides={}, modifiedCount=1) {
  const order = {orderId:"TEST", _id:"d".repeat(24), __v:7, riderId:userId, store,
    status:"Out for Delivery", riderAssignmentStatus:"PICKED_UP", statusHistory:[],
    total:89.5, paymentMethod:"Cash on Delivery", paymentStatus:"Pending - Cash on Delivery", ...overrides};
  let write;
  t.mock.method(Order,"findOne",async()=>order);
  t.mock.method(Rider,"findOne",async()=>store);
  t.mock.method(Order,"updateOne",async(filter,update)=>{
    write={filter,update};
    if(modifiedCount) Object.assign(order,update.$set);
    return {modifiedCount};
  });
  const res={set(){}, status(code){this.code=code;return this}, json(data){this.data=data}};
  await handler({body:{status:"Delivered",...body},user:{userId,role:"rider"},params:{orderId:"TEST"}},res);
  return {res,write};
}
for (const [name,body,overrides] of [
  ["missing confirmation",{},{}],
  ["wrong amount",{...confirmed,amountPaise:8900},{}],
  ["invalid confirmation",{...confirmed,cashReceived:"true"},{}],
  ["existing receipt",confirmed,{paymentReference:"existing"}],
  ["refunded payment",confirmed,{paymentStatus:"Refunded"}]
]) test("COD blocks "+name,async t=>{
  const {res,write}=await delivery(t,body,overrides);
  assert.equal(res.code,409);
  assert.equal(write,undefined);
});
for (const paymentMethod of ["COD","Cash on Delivery"]) test(paymentMethod+" records cash atomically",async t=>{
  const {res,write}=await delivery(t,confirmed,{paymentMethod});
  assert.equal(res.code,200);
  assert.equal(res.data.order.paymentStatus,"Paid");
  assert.equal(write.filter.total,89.5);
  assert.equal(write.filter.riderId,userId);
  assert.equal(write.filter.paymentReference,null);
  assert.equal(write.filter.status,"Out for Delivery");
  const saved=write.update.$set;
  assert.equal(saved.status,"Delivered");
  assert.equal(saved.paymentStatus,"Paid");
  assert.equal(saved.collectedBy,userId);
  assert.equal(saved.paidAt,saved.riderCompletedAt);
  assert.match(saved.paymentReference,/^COD-/);
});
test("Competing delivery is rejected",async t=>{
  assert.equal((await delivery(t,confirmed,{},0)).res.code,409);
});
test("Verified online payment is never replaced with cash",async t=>{
  const {res,write}=await delivery(t,confirmed,{paymentMethod:"Cashfree Sandbox",paymentStatus:"Paid",paidAt:new Date()});
  assert.equal(res.code,200);
  assert.equal(write.update.$set.collectedBy,undefined);
  assert.equal(write.update.$set.paymentReference,undefined);
});
