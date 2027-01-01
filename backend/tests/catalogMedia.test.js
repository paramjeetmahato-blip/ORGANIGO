const test=require("node:test");
const assert=require("node:assert/strict");
const Library=require("../models/ProductImageLibrary");
const match=require("../utils/matchProductImages");
const owner="012345678901234567890123";
const data={name:"Apple",createdBy:owner,updatedBy:owner,images:["https://example.org/apple.webp"]};
test("Legacy products retain their search identities and covers stay separate",async()=>{
  const product=new Library(data);
  await product.validate();
  assert.equal(product.department,"Unassigned");
  assert.equal(product.mediaType,"Product");
  const cover=new Library({...data,department:"Kitchen",mediaType:"Restaurant cover"});
  await cover.validate();
  assert.notEqual(cover.searchKeys[0],product.searchKeys[0]);
  assert.equal(product.searchKeys[0],"apple");
  await assert.rejects(new Library({...data,department:"invalid"}).validate());
  await assert.rejects(new Library({...data,mediaType:"invalid"}).validate());
});
test("Both exact and quantity matches restrict results to product photos",async t=>{
  const query=t.mock.method(Library,"findOne",filter=>{
    assert.deepEqual(filter.mediaType,{$in:["Product",null]});
    assert.equal(filter.isActive,true);
    return {select:()=>({lean:async()=>null})};
  });
  await match("Apple 1 kg");
  assert.ok(query.mock.callCount()>=2);
});

test("Library audit counts incomplete links without writing catalogue data",async t=>{
  const router=require("../routes/productImages");
  const Product=require("../models/Product");
  const route=router.stack.find(layer=>layer.route?.path==="/audit").route;
  assert.equal(route.methods.get,true);
  const count=t.mock.method(Product,"countDocuments",async()=>2);
  t.mock.method(Library,"countDocuments",async()=>4);
  t.mock.method(Product,"aggregate",async pipeline=>{
    assert.equal(pipeline[1].$lookup.from,Library.collection.name);
    assert.deepEqual(pipeline.at(-1),{$count:"total"});
    return [{total:3}];
  });
  let result;
  await route.stack.at(-1).handle({}, {json:data=>{result=data}});
  assert.equal(count.mock.callCount(),3);
  assert.deepEqual(result.counts,{legacy:2,variants:2,missing:2,broken:3,unassigned:4});
});

test("report is restricted to the owner and rejects malformed filters",async()=>{
  const router=require("../routes/products");
  const route=router.stack.find(layer=>layer.route?.path==="/master/report").route;
  assert.equal(route.stack.length,3);
  const res={set(){},status(code){this.code=code;return this},json(body){this.body=body}};
  await route.stack[1].handle({user:{role:"admin"}},res,()=>assert.fail("unexpected access"));
  assert.equal(res.code,403);
  for(const query of [{view:"other"},{view:"variants",page:"0"},{view:"menus",q:{}}]){
    res.code=null;
    await route.stack[2].handle({query},res);
    assert.equal(res.code,400);
  }
});
test("legacy preview scopes the query, escapes search and paginates without writes",async t=>{
  const router=require("../routes/products");
  const route=router.stack.find(layer=>layer.route?.path==="/master/report").route;
  const Product=require("../models/Product");
  const query={sort(){return this},skip(n){assert.equal(n,25);return this},limit(n){assert.equal(n,26);return this},
    select(){return this},populate(){return this},lean:async()=>Array.from({length:26},()=>({name:"Apple"}))};
  t.mock.method(Product,"find",filter=>{
    assert.equal(filter.catalogBranch,null);
    assert.equal(filter.reviewState,null);
    assert.equal(filter.name.test("Apple"),false);
    assert.equal(filter.name.test(".*"),true);
    return query;
  });
  let body;
  await route.stack[2].handle({query:{view:"migration",q:".*",page:"2"}},{set(){},json(value){body=value}});
  assert.equal(body.rows.length,25);
  assert.equal(body.more,true);
});

test("restaurant report joins the exact outlet rate without purchase data",async t=>{
  const router=require("../routes/products");
  const route=router.stack.find(layer=>layer.route?.path==="/master/report").route;
  t.mock.method(require("../models/Category"),"distinct",async()=>["c"]);
  t.mock.method(require("../models/Product"),"distinct",async()=>["p"]);
  const rows=["a","b"].map(id=>({organizationId:"o",branchId:{_id:id},productId:{_id:"p"}}));
  const query={sort(){return this},skip(){return this},limit(){return this},
    select(){return this},populate(){return this},lean:async()=>rows};
  t.mock.method(require("../modules/inventory/models/Inventory"),"find",filter=>{
    assert.deepEqual(filter.productId,{$in:["p"]});
    return query;
  });
  t.mock.method(require("../models/StorePrice"),"find",filter=>{
    assert.deepEqual(filter.$or[1],{organizationId:"o",branchId:"b",productId:"p",variantId:null});
    return {select:()=>({lean:async()=>[{...filter.$or[1],isActive:true,sellingPaise:12500,purchasePaise:8000}]})};
  });
  let body;
  await route.stack[2].handle({query:{view:"menus"}},{set(){},json(value){body=value}});
  assert.equal(body.rows[0].sellingPaise,null);
  assert.equal(body.rows[1].sellingPaise,12500);
  assert.equal(body.rows[1].purchasePaise,undefined);
  assert.equal(body.rows[1].organizationId,undefined);
});
