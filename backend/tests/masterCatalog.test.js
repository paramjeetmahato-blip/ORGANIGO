const test=require("node:test");
const assert=require("node:assert/strict");
const mongoose=require("mongoose");
const uri=process.env.COMMERCE_TEST_URI;
test("Store approval, location filtering and scoped pricing",{skip:!uri},async t=>{
  assert.match(uri,/^mongodb:\/\/127\.0\.0\.1:\d+\//);
  process.env.JWT_SECRET=require("crypto").randomBytes(32).toString("hex");
  delete process.env.COMMERCE_BRANCH_ID;
  const express=require("express"),app=express();
  app.use(express.json());
  app.use("/categories",require("../routes/categories"));
  app.use("/products",require("../routes/products"));
  app.use("/commerce",require("../routes/commerce"));
  const dbName="catalog_"+new mongoose.Types.ObjectId();
  await mongoose.connect(uri,{dbName});
  const server=app.listen(0,"127.0.0.1");
  t.after(async()=>{
    server.close();
    if(mongoose.connection.name===dbName)await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  const tokens={};
  const admin=new mongoose.Types.ObjectId();
  for(const role of ["admin","superadmin"]){
    const _id=role==="admin"?admin:new mongoose.Types.ObjectId();
    await require("../models/User").collection.insertOne({_id,name:role,phone:role==="admin"?"9000000011":"9000000012",role,isActive:true});
    const user={_id,role,isActive:true};

    const portal=role==="superadmin"?"super-admin":"partner";
    const sid=await require("../utils/adminSessionService")
      .createAdminSession(user,{},portal);

    tokens[role]=require("../utils/loginToken")
      .createLoginToken(user,process.env.JWT_SECRET,sid,portal);
  }
  const location={latitude:22.5504,longitude:85.8025};
  await require("../models/DeliverySettings").create({storeCode:"CHAIBASA_MAIN"});
  const organization=await require("../models/Organization").create({organizationCode:"TEST",businessName:"Fruit",approvalStatus:"APPROVED"});
  const branch=await require("../models/Branch").create({branchName:"Fruit",branchCode:"FRUIT",branchType:"PARTNER",organizationId:organization._id,location,marketplaceEnabled:true,deliveryRadiusKm:3});
  await require("../models/OrganizationMember").create({userId:admin,role:"STORE_MANAGER",organizationId:organization._id,status:"ACTIVE",accessScope:"SELECTED_BRANCHES",branchIds:[branch._id]});
  const category=await require("../models/Category").create({name:"Fruit",slug:"fruit"});
  async function call(path,role,method="GET",body,status=200,extra={}){
    const res=await fetch("http://127.0.0.1:"+server.address().port+path,{method,headers:{
      "Content-Type":"application/json","X-Store-Id":String(branch._id),"X-Delivery-Lat":"22.5504","X-Delivery-Lng":"85.8025",
      ...(role?{Authorization:"Bearer "+tokens[role]}:{}),...extra},body:JSON.stringify(body)});
    const data=await res.json();
    assert.equal(res.status,status,path+" "+data.message);
    return data;
  }
  const item={categoryId:category._id,name:"Papaya",unit:"1 kg",images:[],stock:3,price:60,originalPrice:70,purchasePrice:40,isActive:true};
  const second=(await call("/categories","superadmin","POST",{name:"Lunch",department:"Kitchen",homepage:"Mobile"},201)).category;
  assert.equal(second.department,"Kitchen");
  await call("/categories","superadmin","POST",{name:"Bad",homepage:"Never"},400);
  const rows=[second,category].map(({_id,updatedAt})=>({id:_id,updatedAt}));
  await call("/categories/admin/reorder","admin","POST",{rows},403);
  await call("/categories/admin/reorder","superadmin","POST",{rows});
  await call("/categories/admin/reorder","superadmin","POST",{rows},409);
  assert.equal((await call("/categories",null)).categories[0].name,"Lunch");
  await call("/products/master","superadmin","POST",{...item,imageLibraryId:"bad"},400);
  await call("/products/master","superadmin","POST",{...item,packTemplates:[{style:"Whole",grams:0}]},400);
  const StockMovement=require("../modules/inventory/models/StockMovement");
  await StockMovement.init();
  const {product}=await call("/products","admin","POST",item,201);
  const historyFilter={organizationId:organization._id,branchId:branch._id,productId:product._id};
  const firstMovement=await StockMovement.findOne(historyFilter);
  assert.equal(firstMovement.movementType,"ADJUSTMENT_IN");
  assert.equal(firstMovement.previousStock,0);
  assert.equal(firstMovement.newStock,3);
  assert.equal(String(firstMovement.performedBy),String(admin));
  assert.match(product.sku,/^ORG-[0-9A-F]{24}$/);
  const visible=async(extra)=> (await call("/products",null,"GET",undefined,200,extra)).products.find(p=>p.name===item.name&&p.stock>0);
  assert.ok(!await visible());
  const review="/products/master/"+product._id+"/review";
  const decision={updatedAt:product.updatedAt,action:"approve"};
  await call("/products/"+product._id+"/restore","admin","PATCH",{},404);
  await call("/products/master","admin","POST",item,403);
  await call("/commerce/"+new mongoose.Types.ObjectId()+"/rates","admin","GET",undefined,403);
  await call(review,"admin","PATCH",decision,403);
  await call("/products/master/all","admin","GET",undefined,403);
  await call(review,"superadmin","PATCH",decision);
  await call(review,"superadmin","PATCH",decision,409);
  const shown=await visible();
  assert.equal(shown?.stock,3);
  assert.equal(shown.price,60);
  assert.equal(shown.purchasePrice,undefined);
  assert.equal(shown.requestedBranch,undefined);
  assert.ok(!await visible({"X-Delivery-Lat":"24"}));
  const rate="/commerce/"+branch._id+"/rates/"+product._id;
  const {revision}=await call(rate,"superadmin");
  await call(rate,"admin","PUT",{revision,enabled:false,quantity:3,purchasePaise:4000,sellingPaise:6000,mrpPaise:7000});
  assert.ok(!await visible());
  assert.equal(await StockMovement.countDocuments(historyFilter),1); // Availability only, same quantity.
  const saved=await call("/products/master","superadmin","POST",{...item,name:"Banana",brand:"Orchard",gstRate:0});
  assert.equal(saved.product.stock,0);
  assert.equal(saved.product.brand,"Orchard");
  const path="/commerce/"+branch._id+"/rates/"+saved.product._id;
  const packs=[
    {style:"Whole",grams:500,basePaise:3000,feePaise:0,yieldPercent:100,minutes:0},
    {style:"Diced",grams:250,bulkMin:2,bulkOffPaise:200,basePaise:2500,feePaise:1000,yieldPercent:70,minutes:5}
  ];
  const config={revision:(await call(path,"admin")).revision,quantity:1000,purchasePaise:4000,
    sellingPaise:3000,mrpPaise:3000,enabled:true,packs};
  await call(path,"admin","PUT",{...config,packs:[packs[0],packs[0]]},400);
  const snapshot=await call(path,"admin","PUT",config);
  const bananaHistory={organizationId:organization._id,branchId:branch._id,productId:saved.product._id};
  const adjusted=await StockMovement.findOne(bananaHistory);
  assert.equal(adjusted.stockUnit,"GRAM");
  assert.equal(adjusted.previousStock,0);
  assert.equal(adjusted.newStock,1000);
  const banana=(await call("/products")).products.find(p=>p.name==="Banana");
  assert.deepEqual(banana.packs.map(p=>[p.stock,p.price]),[[2,30],[2,35]]);
  assert.equal(banana.packs[1].rawGrams,undefined);
  const items=banana.packs.map(p=>({productId:p.id,quantity:1}));
  const market=require("../config/marketplace"),commerce=require("../config/commerce");
  const shop=await commerce.store();
  const quote=()=>market.quote(items,shop,location);
  assert.equal((await quote()).charges.subtotal,6500);
  await assert.rejects(market.quote(items,shop,{latitude:24,longitude:85}));
  await assert.rejects(market.quote([{productId:saved.product._id,quantity:1}],shop,location));
  items[1].quantity=2;
  await assert.rejects(quote());
  items[1].quantity=1;
  const plan=await quote();
  const order=new (require("../models/Order"))({store:plan.store,items:plan.rows});
  assert.equal(order.items[1].rawGrams,358);
  const left=async()=> (await call(path,"admin")).quantity;
  await mongoose.connection.transaction(s=>commerce.moveStock(order,-1,s));
  assert.equal(await left(),142);
  await mongoose.connection.transaction(s=>commerce.moveStock(order,1,s));
  assert.equal(await left(),1000);
  const reserved=await StockMovement.find({...bananaHistory,referenceId:order._id,movementType:"ORDER"});
  const released=await StockMovement.find({...bananaHistory,referenceId:order._id,movementType:"ORDER_CANCELLATION"});
  assert.equal(reserved.reduce((sum,row)=>sum+row.quantity,0),858);
  assert.equal(released.reduce((sum,row)=>sum+row.quantity,0),858);
  await call(path,"admin","PUT",{...config,revision:snapshot.revision,packs:[]},400);
  const customer=await require("../models/User").create({name:"Test Customer",phone:"9000000044",role:"customer",password:"local-fixture-only"});
  tokens.customer=require("jsonwebtoken").sign({userId:customer.id,role:"customer"},process.env.JWT_SECRET,{expiresIn:"5m"});
  const initial=await call("/commerce/cart","customer");
  await call("/commerce/cart","customer","PUT",{items:[items[0],{...items[1],quantity:2}],version:initial.version,scope:initial.scope},400);
  const bulk=await call("/commerce/cart","customer","PUT",{items:[{...items[1],quantity:2}],version:initial.version,scope:initial.scope});
  assert.equal(bulk.items[0].price,33);
  const priced=await call("/commerce/quote","customer","POST",{location,scope:bulk.scope,version:bulk.version,extras:{}});
  assert.equal(priced.charges.subtotal,6600);
  const fees="/commerce/"+branch._id+"/settings";
  await call(fees,"superadmin","PUT",{firstBps:2000,firstAbove:6500,delivery:2500,freeAbove:6600,coupon:"FRESH10",discount:1000});
  const discounted=await call("/commerce/quote","customer","POST",{location,scope:bulk.scope,version:bulk.version,extras:{coupon:"fresh10"}});
  assert.equal(discounted.charges.delivery,0);
  assert.equal(discounted.charges.total,5280);
  assert.equal(discounted.groups[0].charges.firstApplied,true);
  await call("/commerce/quote","customer","POST",{location,scope:bulk.scope,version:bulk.version,extras:{coupon:"BAD"}},400);
  const cart=await call("/commerce/cart","customer","PUT",{items,version:bulk.version,scope:bulk.scope});
  assert.deepEqual(cart.items.map(i=>i.unit),["Whole / 500 g","Diced / 250 g"]);
  const reviewBody={location,scope:cart.scope,version:cart.version,extras:{}};
  const preview=await call("/commerce/quote","customer","POST",reviewBody);
  assert.equal(preview.charges.delivery,2500);
  assert.equal(preview.charges.total,9000);
  const req={user:{role:"customer",userId:customer.id,phone:customer.phone},body:{
    ...reviewBody,items,deliveryAddressType:"gps",customer:{phone:customer.phone,address:"Station Road",city:"Chaibasa",state:"Jharkhand",pincode:"833201"},
    planId:preview.planId,expectedTotal:preview.charges.total/100}};
  let result;
  const res={status(){return this;},json(data){result=data;}};
  const routes=require("../routes/Order").stack;
  const handler=(url,method)=>routes.find(l=>l.route?.path===url&&l.route.methods[method]).route.stack.at(-1).handle;
  await handler("/","post")(req,res);
  assert.ok(result.success,result.message);
  assert.equal(await left(),142);
  const stored=await require("../models/Order").findOne({userId:customer._id});
  assert.equal(stored.items[1].cuttingPaise,1000);
  await handler("/my-orders/:orderId/cancel","patch")({...req,params:{orderId:stored.orderId}},res);
  assert.ok(result.success,result.message);
  assert.equal(await left(),1000);
  const list=await call("/products/master/all","superadmin");
  assert.equal(list.products.length,2);
  await call("/products/master/"+saved.product._id,"superadmin","PUT",{...item,name:"Banana",updatedAt:saved.product.updatedAt});
  await call("/products/master","superadmin","POST",{...item,gstRate:-1},400);
});

test("Shared pack templates contain no store prices",()=>{
  const {templates}=require("../routes/masterCatalog");
  const row={style:"Peeled",grams:250};
  assert.deepEqual(templates([{...row,price:99}]),[row]);
  for(const bad of [[row,row],[{...row,grams:1.2}],[{...row,style:"invalid"}],null])assert.throws(()=>templates(bad));
});
