const test=require("node:test");
const assert=require("node:assert/strict");
const mongoose=require("mongoose");
const market=require("../config/marketplace");
const commerce=require("../config/commerce");
const uri=process.env.COMMERCE_TEST_URI;

test("Allocation uses one in-stock seller per line and stable ties",()=>{
  const a={scope:"A",price:50,distance:1,stock:2};
  const b={...a,scope:"B",stock:5};
  assert.equal(market.choose([b,a],2),a);
  assert.equal(market.choose([b,a],3),b);
  assert.equal(market.choose([a,b],6),undefined);
  assert.throws(()=>market.groupLines([{available:false}]),/unavailable/);
  assert.equal(market.groupLines(["a","a","b"].map(storeId=>({storeId,available:true}))).length,2);
});
test("A seller change invalidates the reviewed plan even with the same total",()=>{
  const group={store:{code:"A"},rows:[{id:"a",price:10,quantity:1}],distance:2,
    charges:commerce.bill([{price:10,quantity:1}],{},2)};
  const next={...group,store:{code:"B"}};
  assert.notEqual(market.combine([group]).planId,market.combine([next]).planId);
  assert.equal(market.combine([group,next]).charges.total,2000);
});

test("One COD checkout, store isolation, transaction rollback and independent cancellation",{skip:!uri},async t=>{
  assert.match(uri,/^mongodb:\/\/127\.0\.0\.1:\d+\/?(?:\?replicaSet=[a-zA-Z0-9_-]+)?$/);
  const dbName="market_test_"+new mongoose.Types.ObjectId();
  delete process.env.COMMERCE_BRANCH_ID;
  const User=require("../models/User"),Order=require("../models/Order");
  const Inventory=require("../modules/inventory/models/Inventory"),Price=require("../models/StorePrice");
  const Product=require("../models/Product"),Branch=require("../models/Branch");
  const router=require("../routes/Order");
  const Member=require("../models/OrganizationMember");
  const handler=(path,method)=>router.stack.find(l=>l.route?.path===path&&l.route.methods[method]).route.stack.at(-1).handle;
  await mongoose.connect(uri,{dbName});
  t.after(async()=>{
    try{if(mongoose.connection.name===dbName)await mongoose.connection.dropDatabase();}
    finally{await mongoose.disconnect();}
  });
  await Promise.all(Object.values(mongoose.models).map(model=>model.init()));
  const customer=await User.create({name:"Sample Customer",phone:"9000000011",role:"customer",password:"test-only-unused"});
  const admin=new mongoose.Types.ObjectId();
  const location={latitude:22.5504,longitude:85.8025};
  await require("../models/DeliverySettings").create({storeCode:"CHAIBASA_MAIN"});
  const organization=await require("../models/Organization").create({organizationCode:"TEST",businessName:"Dairy",approvalStatus:"APPROVED"});
  const branch=await Branch.create({branchName:"Dairy",branchCode:"MILK",branchType:"PARTNER",organizationId:organization._id,
    location,marketplaceEnabled:true,deliveryRadiusKm:3});
  await Member.create({userId:admin,role:"STORE_MANAGER",organizationId:organization._id,status:"ACTIVE",
    accessScope:"SELECTED_BRANCHES",branchIds:[branch._id]});
  const fruit=await Product.create({name:"Apple",category:"Fruit",stock:5,price:80});
  const milk=await Product.create({name:"Milk",category:"Dairy",stock:0,price:75});
  const ids={organizationId:organization._id,branchId:branch._id,productId:milk._id};
  await Price.create({...ids,purchasePaise:4000,mrpPaise:7000,sellingPaise:6000,updatedBy:admin});
  await Inventory.create({...ids,stockUnit:"PIECE",quantityOnHand:5});
  const shop=await commerce.store();
  const items=[{productId:fruit.id,quantity:2},{productId:milk.id,quantity:1}];
  const cart=await commerce.Cart.create({scope:shop.scope,userId:customer._id,items});

  // SELLER_ALLOCATION_DATABASE_V1
  const {businessId} = require("../utils/businessId");

  const sellerId = businessId("store",branch._id);

  const mixedItems = [
    {productId:milk.id,quantity:2},
    {
      productId:milk.id,
      storeId:sellerId,
      quantity:3
    }
  ];

  const mixedPlan = await market.quote(
    mixedItems,shop,location
  );

  assert.equal(mixedPlan.groups.length,1);
  assert.equal(mixedPlan.groups[0].rows.length,1);
  assert.equal(mixedPlan.groups[0].rows[0].quantity,5);

  assert.equal(mixedPlan.rows.length,2);
  assert.equal(mixedPlan.charges.subtotal,30000);

  assert.equal(
    mixedPlan.rows.find(
      row=>row.requestedStoreId===sellerId
    ).quantity,3
  );

  assert.equal(
    mixedPlan.rows.find(
      row=>!row.requestedStoreId
    ).quantity,2
  );

  // Combined quantity must not exceed stock.
  await assert.rejects(
    market.quote([
      {productId:milk.id,quantity:3},
      {
        productId:milk.id,
        storeId:sellerId,
        quantity:3
      }
    ],shop,location),
    /unavailable|stock/i
  );

  // An unknown seller must never fall back
  // to another available seller.
  const unknownSeller = businessId(
    "store",
    new mongoose.Types.ObjectId()
  );

  await assert.rejects(
    market.quote([{
      productId:milk.id,
      storeId:unknownSeller,
      quantity:1
    }],shop,location),
    /unavailable/i
  );

  // Quoting must not deduct inventory.
  assert.equal(
    (await Inventory.findOne(ids)).quantityOnHand,
    5
  );

  const extras={tip:101,donation:100};
  const plan=await market.quote(cart.items,shop,location,extras);
  assert.equal(plan.groups.length,2);
  assert.equal(plan.charges.total,22201);
  assert.equal(plan.charges.tip,101);
  assert.equal(plan.charges.donation,100);
  await assert.rejects(market.quote(items,shop,{latitude:23,longitude:85},extras),/unavailable/);
  const req={user:{role:"customer",userId:customer.id,phone:customer.phone},
    body:{items,location,deliveryAddressType:"gps",customer:{phone:customer.phone,address:"Station Road",city:"Chaibasa",state:"Jharkhand",pincode:"833201"},
      planId:plan.planId,version:cart.__v,scope:shop.scope,extras,expectedTotal:222.01}};
  let result;
  const res={status(){return this;},json(data){result=data;}};
  const place=handler("/","post");
  const original=commerce.moveStock;
  let moved=0;
  const mock=t.mock.method(commerce,"moveStock",async(...args)=>{
    if(++moved===2)throw new Error("Second stock write failed");
    return original(...args);
  });
  await place(req,res);
  mock.mock.restore();
  assert.equal(moved,2,result.message);
  assert.equal(await Order.countDocuments(),0);
  assert.equal((await Product.findById(fruit.id)).stock,5);
  assert.equal((await commerce.Cart.findById(cart.id)).items.length,2);
  await place(req,res);
  assert.ok(result.success,result.message);
  assert.equal(result.orders.length,2);
  assert.equal((await commerce.Cart.findById(cart.id)).items.length,0);
  assert.equal((await Inventory.findOne(ids)).quantityOnHand,4);
  assert.equal((await Product.findById(fruit.id)).stock,3);
  const partner=result.orders.find(o=>o.store.branchId);
  await handler("/","get")({user:{role:"admin",userId:String(admin)}},res);
  assert.equal(result.orders.length,1);
  assert.equal(result.orders[0].orderId,partner.orderId);
  await handler("/my-orders/:orderId/cancel","patch")({...req,params:{orderId:partner.orderId}},res);
  assert.ok(result.success,result.message);
  assert.equal((await Inventory.findOne(ids)).quantityOnHand,5);
  assert.equal((await Product.findById(fruit.id)).stock,3);
  assert.equal(await Order.countDocuments({status:"Order Placed"}),1);

  // SELECTED_SELLER_ORDER_V1

  const selectedCart = await commerce.Cart.findById(cart.id);

  selectedCart.items = mixedItems;
  await selectedCart.save();

  const selectedPlan = await market.quote(
    selectedCart.items,
    shop,
    location,
    {},
    null,
    customer._id
  );

  const selectedReq = {
    ...req,
    body: {
      ...req.body,
      items: mixedItems,
      version: selectedCart.__v,
      planId: selectedPlan.planId,
      extras: {},
      expectedTotal:
        selectedPlan.charges.total / 100
    }
  };

  await place(selectedReq,res);

  assert.ok(result.success,result.message);

  assert.equal(
    (await Inventory.findOne(ids)).quantityOnHand,
    0
  );

  assert.equal(
    (await Product.findById(fruit.id)).stock,
    3
  );

  const placed = await Order.findOne({
    userId:customer._id,
    status:"Order Placed",
    "store.branchId":branch._id
  });

  assert.ok(placed);
  assert.equal(placed.items.length,1);
  assert.equal(placed.items[0].quantity,5);

  assert.equal(
    (await commerce.Cart.findById(cart.id))
      .items.length,
    0
  );

  await handler(
    "/my-orders/:orderId/cancel","patch"
  )({
    ...selectedReq,
    params:{orderId:placed.orderId}
  },res);

  assert.ok(result.success,result.message);

  assert.equal(
    (await Inventory.findOne(ids)).quantityOnHand,
    5
  );

  assert.equal(
    (await Product.findById(fruit.id)).stock,
    3
  );

});

test("A published seller cannot resell a branch-owned product via a mismatched price row",async t=>{
  const query=rows=>({select(){return this},session(){return this},lean:async()=>rows});
  const point={latitude:22,longitude:85};
  const row={organizationId:"org",branchId:"other",productId:"sku"};
  const mock=(name,rows)=>t.mock.method(require(name === "Inventory" ? "../modules/inventory/models/Inventory" : "../models/"+name),"find",()=>query(rows));
  mock("Branch",[{_id:"other",organizationId:"org",location:point,deliveryRadiusKm:2}]);
  mock("Organization",[{_id:"org"}]);
  mock("Inventory",[{...row,quantityOnHand:10}]);
  mock("StorePrice",[{...row,sellingPaise:100,mrpPaise:200}]);
  t.mock.method(commerce,"delivery",async()=>({isDeliveryActive:true,hubLatitude:10,hubLongitude:70,deliveryRadiusKm:1}));
  assert.deepEqual(await market.catalog([{_id:"sku",catalogBranch:"owner"}],{},point),[]);
});

test("Preview cart uses the catalogue branch but never grants checkout without an address",async t=>{
  const id="a".repeat(24), branchId="b".repeat(24), organizationId="c".repeat(24);
  const location={latitude:22.55,longitude:85.8};
  const product={_id:id,name:"Banana (half dozen)",stock:0,price:40};
  const shop={scope:"CHAIBASA_MAIN"};
  const line={productId:id,quantity:1};
  const key={branchId,organizationId,productId:id};
  function rows(model,values){
    t.mock.method(require(model === "Inventory" ? "../modules/inventory/models/Inventory" : "../models/"+model),"find",()=>({
      select(){return this;},session(){return this;},lean:async()=>values
    }));
  }
  rows("Branch",[{_id:branchId,organizationId,location,deliveryRadiusKm:5}]);
  rows("Organization",[{_id:organizationId}]);
  rows("Inventory",[{...key,stockUnit:"PIECE",quantityOnHand:2}]);
  rows("StorePrice",[{...key,sellingPaise:4000,mrpPaise:4000}]);
  t.mock.method(require("../config/freshPacks"),"products",async()=>[product]);
  t.mock.method(commerce,"delivery",async()=>({
    hubLatitude:location.latitude,hubLongitude:location.longitude,isDeliveryActive:true,deliveryRadiusKm:5
  }));
  const [listing]=await market.catalog([product],shop,location);
  const [item]=await market.cartLines([line],shop,null);
  assert.equal(item.available,true);
  assert.equal(item.stock,2);
  assert.equal(item.storeId,listing.storeId);
  assert.equal((await market.cartLines([{...line,quantity:3}],shop,null))[0].available,false);
  assert.equal((await market.cartLines([line],shop,{latitude:23,longitude:85}))[0].available,false);
  await assert.rejects(market.quote([line],shop,null),/valid delivery location/);
});

test("Directory and allocation use the same eligible stores in distance order",()=>{
  const point={latitude:22.55,longitude:85.8};
  const shop={_id:"b",location:point,deliveryRadiusKm:2};
  const farther={...shop,_id:"c",location:{...point,latitude:22.56}};
  const rows=[farther,shop,{...shop,_id:"a"},{...farther,deliveryRadiusKm:0.1},{...shop,location:null}];
  assert.deepEqual(market.nearbyStores(rows,point).map(b=>b._id),["a","b","c"]);
  assert.deepEqual(market.nearbyStores(rows,null),[]);
  assert.equal(market.locationFromHeaders({get:()=>"  "}),null);
  assert.equal(shop.km,undefined);
});
