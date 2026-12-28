const test=require("node:test");
const assert=require("node:assert/strict");
const model=require("../models/AddressRequest");
const router=require("../routes/Addresses");
const auth=require("../middleware/authenticateCustomer");
function handler(path,verb){
  const route=router.stack.find(l=>l.route?.path===path && l.route.methods[verb]).route;
  if(path!=="/requests/respond")assert.ok(route.stack.some(l=>l.handle===auth));
  return route.stack.at(-1).handle;
}
test("Private address requests require ownership, expire and accept a single response",async t=>{
  const res={code:200,status(n){this.code=n;return this},json(data){return data}};
  const user={_id:"owner"};
  let record;
  t.mock.method(model,"create",async data=>record={...data,_id:"a".repeat(24)});
  const {token,id}=await handler("/requests","post")({user},res);
  assert.equal(token.length,64);
  assert.ok(!JSON.stringify(record).includes(token));
  assert.ok(record.expiresAt>Date.now() && record.expiresAt<=Date.now()+1800000);
  t.mock.method(model,"updateOne",async (query,update)=>{
    assert.deepEqual(query.answer,{$exists:false});
    if(record.answer||record.digest!==query.digest||record.expiresAt<=query.expiresAt.$gt)return {modifiedCount:0};
    record.answer=update.$set.answer;
    return {modifiedCount:1};
  });
  const body={token,houseNo:"2",area:"Pulhatu",city:"Chaibasa",state:"Jharkhand",pincode:"833201",latitude:22.55,longitude:85.8,phone:"1234567890"};
  const respond=handler("/requests/respond","post");
  await respond({body:{...body,latitude:null}},res);
  assert.equal(res.code,400);
  await respond({body:{...body,token:"b".repeat(64)}},res);
  assert.equal(res.code,410);
  assert.equal((await respond({body},res)).success,true);
  assert.equal(record.answer.phone,undefined);
  assert.equal(record.answer.token,undefined);
  await respond({body:{...body,houseNo:"3"}},res);
  assert.equal(res.code,410);
  assert.equal(record.answer.houseNo,"2");
  t.mock.method(model,"findOne",filter=>({select:()=>({lean:async()=>filter.owner===record.owner &&
    filter._id===id && filter.expiresAt.$gt<record.expiresAt?record:null})}));
  const read=handler("/requests/:id","get");
  const params={id};
  assert.equal((await read({user,params},res)).answer.area,"Pulhatu");
  assert.equal((await read({user:{_id:"other"},params},res)).answer,undefined);
  record.expiresAt=new Date(0);
  assert.equal((await read({user,params},res)).answer,undefined);
  t.mock.method(model,"deleteOne",async filter=>assert.equal(filter.owner,user._id));
  await handler("/requests/:id","delete")({user,params},res);
});
