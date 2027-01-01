const fresh=require("../config/freshPacks");
const market=require("../config/marketplace");
const {normalizeSellerCart}=require("../utils/normalizeSellerCart");
const {cartIdentity}=require("../utils/cartIdentity");
const router=require("express").Router();

// V146_ROUTE_RATE_LIMITS
const {
  guestCartLimiter,
  cartReadLimiter,
  cartWriteLimiter,
  quoteLimiter
}=require("../middleware/apiRateLimits");
const mongoose=require("mongoose");
const {protect,authorize}=require("../middleware/auth");
const {Cart,History,Fees,policy,store,check}=require("../config/commerce");
const Branch=require("../models/Branch");
const Product=require("../models/Product");
const Price=require("../models/StorePrice");
const Inventory=require("../modules/inventory/models/Inventory");
const {recordMovement}=require("../modules/inventory/services/stockMovements");
const {businessId}=require("../utils/businessId");

const run=fn=>async(req,res)=>{
  res.set("Cache-Control","no-store");
  try { res.json(await fn(req)); }
  catch(e) {
    const conflict=e.name==="VersionError"||e.code===11000;
    res.status(conflict?409:e.customerMessage?400:500).json({message:conflict?"Data changed. Refresh and retry.":e.customerMessage||"Store temporarily unavailable."});
  }
};

router.post("/cart/validate",guestCartLimiter,run(async req=>{
  const {productIds}=req.body||{};

  check(
    Array.isArray(productIds) &&
    productIds.length<=100 &&
    productIds.every(id=>
      typeof id==="string" &&
      /^[a-f0-9]{24}$/i.test(id)
    ),
    "Invalid product IDs."
  );

  // V146_PARALLEL_LOOKUP
  const [products,packs]=await Promise.all([
    Product.find({
      _id:{$in:productIds}
    }).select("_id").lean(),
    fresh.lookup(productIds)
  ]);

  return {
    existingIds:[
      ...new Set([
        ...products.map(p=>String(p._id)),
        ...packs.keys()
      ])
    ]
  };
}));

router.use(protect);
const customer=authorize("customer");
async function existingCartItems(items){
  const entries=normalizeSellerCart(items);
  if(!entries.length) return [];
  const productIds=[
    ...new Set(entries.map(i=>i.productId))
  ];

  const [products,packs]=await Promise.all([
    Product.find({
      _id:{$in:productIds}
    }).select("_id").lean(),
    fresh.lookup(productIds)
  ]);

  const ids=new Set(products.map(p=>String(p._id)));
  return entries.filter(i=>ids.has(i.productId)||packs.has(i.productId));
}

async function current(req){
  const shop=await store();
  const filter={scope:shop.scope,userId:req.user.userId};
  const cart=await Cart.findOne(filter) || await Cart.findOneAndUpdate(filter,
    {$setOnInsert:{...filter,__v:0}},{returnDocument: "after",upsert:true});
  const remaining=await existingCartItems(cart.items);
  if(remaining.length!==cart.items.length){
    cart.items=remaining;
    await cart.save();
  }
  return {cart,shop};
}
async function view(cart,shop,req,rows){
  return {cartId:businessId("cart",cart._id),scope:shop.scope,version:cart.__v,
    items:rows ?? await market.cartLines(cart.items,shop,market.locationFromHeaders(req))};
}
router.get("/cart",customer,cartReadLimiter,run(async req=>{
  const {cart,shop}=await current(req);
  return view(cart,shop,req);
}));
router.put("/cart",customer,cartWriteLimiter,run(async req=>{
  const {cart,shop}=await current(req);
  const {items,version,scope,mergeId}=req.body;
  check(Array.isArray(items),"Invalid cart.");
  if(mergeId && cart.imports.includes(mergeId)) return view(cart,shop,req);
  check(scope===shop.scope && version===cart.__v,"Your cart changed on another device. Refresh and retry.");
  if(mergeId){
    check(typeof mergeId==="string" && /^[a-f0-9-]{36}$/.test(mergeId),"Invalid import.");
    cart.imports.push(mergeId);
  }
  const next=await existingCartItems(mergeId?[...cart.items,...items]:items);
  const rows=await market.cartLines(next,shop,market.locationFromHeaders(req));
  for(const row of rows){
    const previous=cart.items.find(i=>
      cartIdentity(i.productId,i.storeId)===
      cartIdentity(row.productId,row.requestedStoreId)
    );
    check(mergeId || row.available || previous?.quantity>=row.quantity,"Not enough stock for "+row.name);
  }
  cart.items=next;
  await cart.save();
  return view(cart,shop,req,rows);
}));
router.post("/quote",customer,quoteLimiter,run(async req=>{
  const {cart,shop}=await current(req);
  check(cart.__v===req.body.version && shop.scope===req.body.scope,"Cart changed. Refresh before ordering.");
  return market.quote(cart.items,shop,req.body.location,req.body.extras,null,req.user.userId);
}));

router.use("/stores",authorize("superadmin"));
router.use("/:id/settings",authorize("superadmin"));
router.get("/stores",run(async()=>{
  const branches=await Branch.find({isActive:true}).select("branchName branchCode");
  return {active:(await store()).scope,stores:[{id:"default",name:"Chaibasa · master",scope:"CHAIBASA_MAIN"},
    ...branches.map(b=>({id:b.id,name:b.branchName+" · "+b.branchCode,scope:businessId("store",b.id)}))]};
}));
const selected=(req,s)=>store(s,req.params.id==="default"?"":req.params.id);
router.get("/:id/settings",run(async req=>{
  const shop=await selected(req);
  const fees=await Fees.findById(shop.scope);
  const changes=await History.find({scope:shop.scope}).sort({createdAt:-1}).limit(20);
  return {rules:policy(fees?.rules),changes};
}));
router.put("/:id/settings",run(async req=>{
  const rules=policy(req.body);
  await mongoose.connection.transaction(async session=>{
    const {scope}=await selected(req,session);
    const old=await Fees.findByIdAndUpdate(scope,{rules},{session,upsert:true});
    await History.create([{scope,actor:req.user.userId,before:old?.rules,after:rules}],{session});
  });
  return {rules};
}));

const {assertStoreAccess}=require("../middleware/storeAccess");
router.use("/:id/rates",authorize("admin","superadmin"),async (req,res,next)=>{
  try {
    if(req.user.role==="superadmin" && /^\/overview\/?$/i.test(req.path))return res.sendStatus(403);
    await assertStoreAccess(req.user,req.params.id,"MANAGE_INVENTORY",{allowSuperAdmin:true});
    next();
  } catch(error) { res.status(error.status || 500).json({message:"Store inventory unavailable."}); }
});
router.get("/:id/rates/overview",run(async req=>{
  const branch=await Branch.findOne({_id:req.params.id,isActive:true})
    .select("organizationId address.city address.state marketplaceEnabled deliveryRadiusKm").lean();
  check(branch,"Store unavailable.");
  const rows=await Inventory.aggregate([
    {$match:{branchId:branch._id,organizationId:branch.organizationId,isActive:true,variantId:null}},
    {$lookup:{from:Product.collection.name,localField:"productId",foreignField:"_id",as:"product"}},
    {$unwind:"$product"},
    {$match:{"product.isActive":true}},
    {$project:{name:"$product.name",unit:"$product.unit",quantityOnHand:1,stockUnit:1}},
    {$sort:{quantityOnHand:1,name:1}},
    {$facet:{
      counts:[{$group:{_id:null,total:{$sum:1},
        empty:{$sum:{$cond:[{$lte:["$quantityOnHand",0]},1,0]}},
        low:{$sum:{$cond:[{$and:[{$gt:["$quantityOnHand",0]},{$lte:["$quantityOnHand",5]},{$eq:["$stockUnit","PIECE"]}]},1,0]}}
      }}],
      alerts:[{$match:{quantityOnHand:{$lte:5},stockUnit:"PIECE"}},{$limit:6}]
    }}
  ]);
  return {address:branch.address,enabled:!!branch.marketplaceEnabled,radius:branch.deliveryRadiusKm,
    inventory:rows[0]?.counts[0]||{total:0,empty:0,low:0},alerts:rows[0]?.alerts||[]};
}));
router.get("/:id/rates",run(async()=>({
  products:await Product.find({catalogBranch:null,isActive:true}).select("name unit packTemplates").sort({name:1})
})));

async function stockRecords(req,session=null){
  const shop=await selected(req,session);
  check(shop.filter && mongoose.isObjectIdOrHexString(req.params.product),"Select a branch and product.");
  const product=await Product.findOne({_id:req.params.product,isActive:true,catalogBranch:null}).session(session);
  check(product,"Unknown product.");
  const filter={...shop.filter,productId:product._id};
  const price=await Price.findOne(filter).select("+purchasePaise").session(session);
  const stock=await Inventory.findOne(filter).session(session);
  check(!stock || stock.stockUnit==="PIECE" || (stock.stockUnit==="GRAM" && price?.packs?.length),"Weight inventory requires an explicit pack conversion.");
  return {shop,filter,price,stock};
}
function snapshot(price,stock){
  return {packs:price?.packs||[],purchasePaise:price?.purchasePaise??0,mrpPaise:price?.mrpPaise??0,sellingPaise:price?.sellingPaise??0,
    enabled:stock?.isActive!==false && price?.isActive!==false,quantity:stock?.quantityOnHand??0,revision:[price?.updatedAt?.getTime(),stock?.updatedAt?.getTime(),stock?.quantityOnHand].join("/")};
}
router.get("/:id/rates/:product",run(async req=>{
  const {price,stock}=await stockRecords(req);
  return snapshot(price,stock);
}));
router.put("/:id/rates/:product",run(async req=>{
  const {purchasePaise,mrpPaise,sellingPaise,quantity,revision}=req.body;
  check([purchasePaise,mrpPaise,sellingPaise,quantity].every(x=>Number.isSafeInteger(x)&&x>=0&&x<=1e9) &&
    sellingPaise>0 && sellingPaise<=mrpPaise,"Check sale price, MRP and stock.");
  return mongoose.connection.transaction(async session=>{
    const {shop,filter,price,stock}=await stockRecords(req,session);
    const before=snapshot(price,stock);
    check(revision===before.revision,"Stock or price changed. Reload before saving.");
    const actor=req.user.userId;
    const enabled=req.body.enabled??before.enabled;
    check(typeof enabled==="boolean","Invalid availability.");
    const rate=price||new Price(filter);
    const weighed=Boolean(req.body.packs?.length);
    check(!stock || (stock.stockUnit==="GRAM" ? weighed : !weighed||stock.quantityOnHand===0),
      "Only empty pack inventory can switch to grams. Gram inventory stays in grams.");
    if(weighed && stock?.stockUnit==="PIECE"){
      check(!await require("../models/Order").exists({"store.branchId":filter.branchId,"items.productId":String(filter.productId)}).session(session),
        "Use a new listing for gram inventory when pack orders already exist.");
    }
    if(weighed){
      rate.packs=fresh.configure(req.body.packs,price?.packs,check);
      check(sellingPaise===rate.packs[0].basePaise+rate.packs[0].feePaise,"Check the first pack price.");
    }
    rate.set({purchasePaise,mrpPaise,sellingPaise,updatedBy:actor,isActive:enabled});
    await rate.save({session});
    const inventory=stock||new Inventory({...filter,stockUnit:"PIECE"});
    inventory.set({stockUnit:weighed?"GRAM":"PIECE",quantityOnHand:quantity,isActive:enabled,updatedBy:actor});
    await inventory.save({session});
    await recordMovement(inventory,before.quantity,inventory.quantityOnHand,{kind:"adjustment",actor},session);
    const after=snapshot(rate,inventory);
    await History.create([{scope:shop.scope,productId:filter.productId,actor,before,after}],{session});
    return after;
  });
}));
module.exports=router;
