const fresh=require("./freshPacks");
const mongoose = require("mongoose");
const Product = require("../models/Product");
const Price = require("../models/StorePrice");
const Inventory = require("../modules/inventory/models/Inventory");
const {recordMovement,requireTransaction}=require("../modules/inventory/services/stockMovements");
const Branch = require("../models/Branch");
const Settings = require("../models/DeliverySettings");
const { businessId } = require("../utils/businessId");
const { calculateDistance } = require("./delivery");

const { Schema } = mongoose;
const oid = Schema.Types.ObjectId;
const cartSchema = new Schema({
  userId: { type: oid, required:true, ref:"User" },
  scope: { type:String, required:true },
  items: [{
    _id:false,
    productId:oid,
    quantity:Number,
    storeId:{
      type:String,
      default:null,
      validate:{
        validator:value=>value==null ||
          /^STR-[A-F0-9]{24}$/.test(value),
        message:"Invalid seller ID."
      }
    }
  }],
  imports: [String],
}, { timestamps:true, optimisticConcurrency:true });
cartSchema.index({ userId:1, scope:1 }, {unique:true});
const Cart = mongoose.model("CustomerCart",cartSchema);
const History = mongoose.model("CommerceChange",new Schema({
  scope:String, productId:oid, actor:oid, before:Schema.Types.Mixed, after:Schema.Types.Mixed
},{timestamps:true}));

function check(valid,message) {
  if (!valid) throw Object.assign(new Error(message),{customerMessage:message});
}

function normalize(items) {
  check(Array.isArray(items) && items.length<=200,"Use at most 100 cart lines.");
  const counts = new Map();
  for (const item of items) {
    const id = String(item?.productId || "").toLowerCase();
    check(/^[a-f0-9]{24}$/.test(id) && Number.isInteger(item.quantity) && item.quantity>0,"Invalid product or quantity.");
    const count=(counts.get(id)||0)+item.quantity;
    check(count<=100,"Maximum 100 packs per product.");
    counts.set(id,count);
  }
  check(counts.size<=100,"Use at most 100 products.");
  return Array.from(counts,([productId,quantity])=>({productId,quantity}));
}

// A storefront is bound by the server. A missing configured branch never falls back to master prices.
async function store(session=null, id=process.env.COMMERCE_BRANCH_ID) {
  if (!id) return {scope:"CHAIBASA_MAIN",name:"ORGANIGO Chaibasa"};
  check(mongoose.isObjectIdOrHexString(id),"Invalid store selection.");
  const branch=await Branch.findOne({_id:id,isActive:true}).select("+vendorSchedule").session(session);
  check(branch,"Store unavailable.");
  check(await require("../models/Organization").exists({_id:branch.organizationId,isActive:true,approvalStatus:"APPROVED"}).session(session),"Store organization unavailable.");
  return {scope:businessId("store",id),name:branch.branchName,branch,
    filter:{organizationId:branch.organizationId,branchId:branch._id,variantId:null}};
}

async function delivery(shop,session=null) {
  const settings=await Settings.findOne({storeCode:"CHAIBASA_MAIN"}).session(session);
  check(settings,"Delivery settings unavailable.");
  if (!shop.branch) return settings;
  const b=shop.branch;
  check(b.location.latitude!=null && b.location.longitude!=null,"Store location missing.");
  return { ...settings.toObject(),hubLatitude:b.location.latitude,hubLongitude:b.location.longitude,
    deliveryRadiusKm:b.deliveryRadiusKm,storeName:b.branchName,address:b.address.addressLine,
    city:b.address.city,state:b.address.state,pincode:b.address.pincode };
}

async function catalog(products,shop,session=null) {
  const rows=products.map(p=>p.toObject ? p.toObject() : {...p});
  let prices, stocks;
  if(shop.filter){
    const query={...shop.filter,productId:{$in:rows.map(p=>p.rawProductId||p._id)},isActive:true};
    // V146_PARALLEL_CATALOG
    let priceRows, stockRows;

    if(session){
      priceRows=await Price.find(query).session(session);
      stockRows=await Inventory.find(query).session(session);
    }else{
      [priceRows,stockRows]=await Promise.all([
        Price.find(query),
        Inventory.find(query)
      ]);
    }

    prices=new Map(
      priceRows.map(p=>[String(p.productId),p])
    );

    stocks=new Map(
      stockRows.map(p=>[String(p.productId),p])
    );
  }
  return rows.flatMap(p=>{
    if (p.catalogBranch && String(p.catalogBranch)!==String(shop.filter?.branchId)) return [];
    const id=String(p._id);
    if(shop.filter){
      const key=String(p.rawProductId||id);
      const inv=stocks.get(key);
      const offer=fresh.offer(prices.get(key),inv,p.optionId);
      if(!offer)return [];
      if(p.optionId)p.rawAvailable=inv.quantityOnHand;
      Object.assign(p,{...offer,variants:[],bulkPriceTiers:[],pricingMode:"single"});
    }
    if(p.variants) p.variants=p.variants.map(v=>v._id?{...v,businessId:businessId("variant",v._id)}:v);
    return [{...p,businessId:businessId("product",id),storeId:shop.scope}];
  });
}

async function lines(items,shop,session=null,strict=true) {
  const entries=normalize(items);
  const products=await fresh.products(entries.map(i=>i.productId),session);
  const used=new Map();
  const lookup=new Map((await catalog(products,shop,session)).map(p=>[String(p._id),p]));
  return entries.map(({productId,quantity})=>{
    const p=lookup.get(productId);
    let available=Boolean(p && !p.packs && p.stock>=quantity);
    if(p?.rawProductId){
      const key=String(p.rawProductId);
      const total=(used.get(key)||0)+p.rawGrams*quantity;
      used.set(key,total);
      available=available && total<=p.rawAvailable;
    }
    if(strict) check(available,(p?.name||"A product")+" is unavailable in this quantity. Update your cart.");
    return {productId,id:productId,quantity,available,...(p?.optionId?{rawProductId:p.rawProductId,rawGrams:p.rawGrams,netGrams:p.netGrams,
      cuttingPaise:p.cuttingPaise,minutes:p.minutes}:{}),sku:p?.sku,hsn:p?.hsn,stock:p?.stock||0,name:p?.name||"Unavailable product",
      image:p?.image,unit:p?.unit,...fresh.packPrice(p,quantity)};
  });
}

const feeKeys=["delivery","perKm","freeAbove","packing","handling","platform","discount","gstBps","firstAbove","firstBps"];
function policy(data={}) {
  const result={};
  for(const key of feeKeys){
    const n=data[key]??0;
    check(Number.isSafeInteger(n)&&n>=0&&n<=(key.endsWith("Bps")?10000:10000000),"Invalid "+key);
    result[key]=n;
  }
  result.coupon=String(data.coupon||"").trim().toUpperCase();
  check(/^[A-Z0-9_-]{0,24}$/.test(result.coupon),"Invalid coupon format.");
  return result;
}
const Fees=mongoose.model("StoreFees",new Schema({_id:String,rules:Object},{timestamps:true}));
function bill(items,rules,distance,extras={},firstOrder=false) {
  const f=policy(rules);
  check(items.length && Number.isFinite(distance) && distance>=0,"Invalid delivery distance or empty order.");
  const subtotal=items.reduce((sum,p)=>sum+Math.round(p.price*100)*p.quantity,0);
  check(extras && typeof extras==="object" && !Array.isArray(extras),"Invalid extras.");
  const tip=extras.tip??0, donation=extras.donation??0;
  check(Number.isSafeInteger(tip)&&tip>=0&&tip<=100000&&[0,100].includes(donation),"Invalid tip or donation.");
  const code=String(extras.coupon||"").trim().toUpperCase();
  check(!code || code===f.coupon,"Coupon not valid.");
  const couponDiscount=code?Math.min(f.discount,subtotal):0;
  const firstBps=firstOrder ? f.firstBps : 0;
  const welcome=subtotal>f.firstAbove?Math.round(subtotal*firstBps/10000):0;
  const discount=Math.max(couponDiscount,welcome);
  const firstApplied=welcome>couponDiscount;
  const delivery=f.freeAbove && subtotal>=f.freeAbove ? 0 : f.delivery+Math.round(f.perKm*distance);
  const {packing,handling,platform,gstBps}=f;
  const fees=delivery+packing+handling+platform;
  // Catalogue prices are inclusive. This configurable rate applies only to service charges.
  const gst=Math.round(fees*gstBps/10000);
  const total=subtotal-discount+fees+gst+tip+donation;
  check(Number.isSafeInteger(total)&&total>=0,"Invalid order amount.");
  return {subtotal,delivery,handling,packing,platform,discount,coupon:firstApplied?"":code,firstApplied,firstBps,firstAbove:f.firstAbove,freeAbove:f.freeAbove,gstBps,gst,tip,donation,total};
}
async function quote(items,shop,location,extras,session=null,firstOrder=false) {
  check(require("./vendorAvailability")(shop.branch),"Vendor not accepting orders.");
  const settings=await delivery(shop,session);
  const {latitude,longitude}=location||{};
  check(Number.isFinite(latitude)&&Number.isFinite(longitude)&&Math.abs(latitude)<=90&&Math.abs(longitude)<=180,"Select a delivery location.");
  const distance=calculateDistance(settings.hubLatitude,settings.hubLongitude,latitude,longitude);
  check(settings.isDeliveryActive && distance<=settings.deliveryRadiusKm,"Delivery unavailable at this location.");
  const rows=await lines(items,shop,session);
  const fees=await Fees.findById(shop.scope).session(session);
  return {rows,charges:bill(rows,fees?.rules,distance,extras,firstOrder),distance,
    store:{code:shop.scope,name:settings.storeName,address:[settings.address,settings.city,settings.state,settings.pincode].filter(Boolean).join(", "),
      branchId:shop.filter?.branchId,organizationId:shop.filter?.organizationId}};
}

async function moveStock(order,sign,session) {
  const branch=order.store?.branchId;
  check(sign===-1||sign===1,"Invalid stock direction.");
  if(branch){
    requireTransaction(session);
    check(mongoose.isObjectIdOrHexString(order._id),"Invalid order stock reference.");
    if(await require("../modules/accounting/services/orderCostReservations").tryMove(order,sign,session))return;
  }
  for(const item of order.items){
    const amount=item.quantity*(item.rawProductId?item.rawGrams:1);
    check(Number.isSafeInteger(amount)&&amount>0&&(!item.rawProductId||branch),"Invalid stock amount.");
    const field=branch?"quantityOnHand":"stock";
    const filter=branch?{branchId:branch,organizationId:order.store.organizationId,
      productId:item.rawProductId||item.productId,variantId:null,stockUnit:item.rawProductId?"GRAM":"PIECE"}:{_id:item.productId};
    if(sign<0) Object.assign(filter,{isActive:true,[field]:{$gte:amount}});
    if(branch){
      if(sign>0)filter[field]={$gte:0,$lte:Number.MAX_SAFE_INTEGER-amount};
      const previous=await Inventory.findOneAndUpdate(filter,{$inc:{[field]:sign*amount}},
        {session,returnDocument:"before",lean:true});
      check(previous,"Stock changed. Refresh your cart.");
      await recordMovement(previous,previous.quantityOnHand,previous.quantityOnHand+sign*amount,
        {kind:"order",referenceId:order._id},session);
    }else{
      // Legacy unscoped product stock remains outside the branch inventory audit.
      const result=await Product.updateOne(filter,{$inc:{[field]:sign*amount}},{session});
      check(result.matchedCount,"Stock changed. Refresh your cart.");
    }
  }
}
module.exports={Cart,History,Fees,policy,normalize,store,delivery,catalog,lines,bill,quote,moveStock,check};
