const test = require("node:test");
const assert = require("node:assert/strict");
const payments = require("../config/payments");
const { online, waiting, pending } = payments;

function fixture(t, overrides={}) {
  const order={_id:"1",orderId:"ORG-123",status:waiting,paymentMethod:online,paymentStatus:pending,
    total:112.5,paymentExpiresAt:new Date(Date.now()+60000),paymentStartedAt:new Date(),
    items:[{productId:"p1",quantity:2}],...overrides};
  const routes={};
  let stock=0;
  const router={get(){},post(path,protect,roles,handler){routes[path]={roles,handler};}};
  function match(filter) {
    return Object.entries(filter).every(([key,v])=>v?.$in ? v.$in.includes(order[key]) :
      v?.$gt ? order[key]>v.$gt : v===order[key] || (v===null && order[key]==null));
  }
  const Order={
    db:{name:"organigo_testing",transaction:fn=>fn({})},
    findOne:filter=>({select:()=>match(filter)?order:null}),
    findOneAndUpdate:(filter,change)=>({select:()=>match(filter)?Object.assign(order,change.$set):null}),
    updateOne:(filter,change)=>{
      if (!match(filter)) return {modifiedCount:0};
      Object.assign(order,change.$set);
      return {modifiedCount:1};
    }
  };
  const Product={updateOne:(_,change)=>{stock+=change.$inc.stock;return {matchedCount:1};}};
  const timer=payments.install(router,{Order,Product,protect:()=>{},authorize:(...roles)=>roles});
  t.after(()=>clearInterval(timer));
  const request=async(operation,role="superadmin",userId="admin")=>{
    const route=routes[operation==="cash"?"/:orderId/collect":"/:orderId/payment/:operation"];
    const res={code:200,status(n){this.code=n;return this;},set(){},json(data){this.data=data;}};
    if (!route.roles.includes(role)) return {code:403};
    await route.handler({user:{role,userId},params:{orderId:order.orderId,operation}},res);
    return res;
  };
  return {order,request,stock:()=>stock};
}

test("cash can only be recorded once on delivered COD, by staff",async t=>{
  const {order,request}=fixture(t,{paymentMethod:"Cash on Delivery",paymentStatus:"Pending - Cash on Delivery",status:"Order Placed"});
  assert.equal((await request("cash")).code,409);
  order.status="Delivered";
  assert.equal((await request("cash","customer")).code,403);
  assert.equal((await request("cash")).code,200);
  assert.match(order.paymentReference,/^COD-/);
  assert.equal(order.collectedBy,"admin");
  assert.equal((await request("cash")).code,409);
});

function sandbox(t) {
  const env={CASHFREE_SANDBOX_ENABLED:"true",CASHFREE_SANDBOX_APP_ID:"fixture",CASHFREE_SANDBOX_SECRET:"fixture"};
  for (const [key,value] of Object.entries(env)) {
    const old=process.env[key];
    process.env[key]=value;
    t.after(()=>{if (old===undefined) delete process.env[key];else process.env[key]=old;});
  }
}
test("sandbox stays off outside the test database and without explicit opt-in",t=>{
  sandbox(t);
  assert.equal(payments.enabled("organigo"),false);
  assert.equal(payments.enabled("organigo_testing"),true);
  delete process.env.CASHFREE_SANDBOX_ENABLED;
  assert.equal(payments.enabled("organigo_testing"),false);
});
test("only a verified matching INR order can release fulfilment",async t=>{
  sandbox(t);
  const {order,request}=fixture(t,{userId:"buyer"});
  const data={order_id:order.orderId,order_amount:0,order_currency:"INR",cf_order_id:"912",order_status:"PAID"};
  const remote=t.mock.method(global,"fetch",async()=>Response.json(data));
  assert.equal((await request("start","customer","other")).code,404);
  assert.equal((await request("start","admin")).code,403);
  assert.equal(remote.mock.callCount(),0);
  assert.equal((await request("check")).code,502);
  assert.equal(order.status,waiting);
  data.order_amount=order.total;
  for(const patch of [{order_id:"another"},{order_currency:"USD"}]) {
    assert.throws(()=>payments.verifiedStatus(order,{...data,...patch}));
  }
  await request("check");
  assert.equal(order.paymentStatus,"Paid");
  assert.equal(order.status,"Order Placed");
  assert.equal(order.paymentReference,"CF-TEST-912");
  assert.equal((await request("cash")).code,409);
});
test("expired reservations restore stock once, including abandoned checkout",async t=>{
  sandbox(t);
  const remote=t.mock.method(global,"fetch",async()=>Response.json({order_id:"ORG-123",order_amount:112.5,order_currency:"INR",cf_order_id:"123",order_status:"EXPIRED"}));
  for(const paymentStartedAt of [null,new Date()]){
    const {order,request,stock}=fixture(t,{paymentExpiresAt:new Date(0),paymentStartedAt});
    await request("check");
    await request("check");
    assert.equal(order.status,"Cancelled");
    assert.equal(stock(),2);
  }
  assert.equal(remote.mock.callCount(),1);
});
test("hosted checkout uses the saved amount and the same key on retries",async t=>{
  sandbox(t);
  const {request,order}=fixture(t,{userId:"buyer",checkoutKey:"abc",paymentStartedAt:null});
  const remote=t.mock.method(global,"fetch",async()=>Response.json({order_id:"ORG-123",order_amount:112.5,order_currency:"INR",cf_order_id:"123",order_status:"ACTIVE",payment_session_id:"demo"}));
  for(let i=0;i<2;i++){
    const result=await request("start","customer","buyer");
    assert.equal(result.data.sessionId,"demo");
    const [url,options]=remote.mock.calls[i].arguments;
    assert.equal(url,"https://sandbox.cashfree.com/pg/orders");
    assert.equal(JSON.parse(options.body).order_amount,order.total);
    assert.equal(options.headers["x-idempotency-key"],"abc");
  }
  assert.equal(order.status,waiting);
});
