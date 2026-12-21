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
    tokens[role]=require("jsonwebtoken").sign({userId:String(_id),role},process.env.JWT_SECRET,{expiresIn:"5m"});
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
  const {product}=await call("/products","admin","POST",item,201);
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
  const saved=await call("/products/master","superadmin","POST",{...item,name:"Banana",brand:"Orchard",gstRate:0});
  assert.equal(saved.product.stock,0);
  assert.equal(saved.product.brand,"Orchard");
  const list=await call("/products/master/all","superadmin");
  assert.equal(list.products.length,2);
  await call("/products/master/"+saved.product._id,"superadmin","PUT",{...item,name:"Banana",updatedAt:saved.product.updatedAt});
  await call("/products/master","superadmin","POST",{...item,gstRate:-1},400);
});
