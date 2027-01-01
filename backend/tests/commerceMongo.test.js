// This suite only connects to a disposable, loopback replica set when explicitly supplied.
const test=require("node:test");
const assert=require("node:assert/strict");
const mongoose=require("mongoose");
const {Cart,lines,moveStock}=require("../config/commerce");
const Price=require("../models/StorePrice");
const Inventory=require("../modules/inventory/models/Inventory");
const Product=require("../models/Product");
const uri=process.env.COMMERCE_TEST_URI;
test("Mongo replica set: cart races, scoped pricing, atomic order rollback",{skip:!uri},async t=>{
  assert.match(uri,/^mongodb:\/\/127\.0\.0\.1:\d+\/?(?:\?replicaSet=[a-zA-Z0-9_-]+)?$/);
  const id=()=>new mongoose.Types.ObjectId();
  const dbName="organigo_test_"+id();
  await mongoose.connect(uri,{dbName,serverSelectionTimeoutMS:4000});
  t.after(async()=>{
    try{if(mongoose.connection.name===dbName) await mongoose.connection.dropDatabase();}
    finally{await mongoose.disconnect();}
  });
  await Promise.all([Cart.init(),Price.init(),Inventory.init(),Product.init()]);
  const product=await Product.create({name:"Test pack",category:"Fruit",price:80,stock:10});
  const userId=id(),organizationId=id();
  const shop={scope:"test",filter:{organizationId,branchId:id(),variantId:null}};
  const key={...shop.filter,productId:product._id};
  const rate={...key,purchasePaise:1000,mrpPaise:3000,sellingPaise:2700,updatedBy:userId};
  await Price.create(rate);
  await assert.rejects(Price.create(rate),e=>e.code===11000);
  await Inventory.create({...key,quantityOnHand:4,stockUnit:"PIECE"});
  const cart=await Cart.create({userId,scope:shop.scope,items:[{productId:product._id,quantity:1}]});
  const stale=await Cart.findById(cart._id);
  cart.items[0].quantity=2;
  await cart.save();
  stale.items[0].quantity=3;
  await assert.rejects(stale.save(),{name:"VersionError"});
  const items=await lines(cart.items,shop);
  assert.equal(items[0].price,27);
  const StockMovement=require("../modules/inventory/models/StockMovement");
  await StockMovement.init();
  const order={_id:id(),items,store:shop.filter};
  await assert.rejects(mongoose.connection.transaction(async session=>{
    await moveStock(order,-1,session);
    throw new Error("Rollback");
  }),/Rollback/);
  assert.equal((await Inventory.findOne(key)).quantityOnHand,4);
  assert.equal(await StockMovement.countDocuments({referenceId:order._id}),0);
  await mongoose.connection.transaction(s=>moveStock(order,-1,s));
  assert.equal((await Inventory.findOne(key)).quantityOnHand,2);
  assert.equal((await Product.findById(product._id)).stock,10);
  const reserved=await StockMovement.findOne({referenceId:order._id,movementType:"ORDER"});
  assert.equal(String(reserved.organizationId),String(organizationId));
  assert.equal(reserved.previousStock,4);
  assert.equal(reserved.newStock,2);
  await mongoose.connection.transaction(s=>moveStock(order,1,s));
  const released=await StockMovement.findOne({referenceId:order._id,movementType:"ORDER_CANCELLATION"});
  assert.equal(released.previousStock,2);
  assert.equal(released.newStock,4);
  assert.equal(await StockMovement.countDocuments({referenceId:order._id}),2);
  assert.equal((await Inventory.findOne(key)).quantityOnHand,4);
});
