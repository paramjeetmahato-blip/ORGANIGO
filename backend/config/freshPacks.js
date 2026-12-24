const mongoose=require("mongoose");
const Price=require("../models/StorePrice");
const Product=require("../models/Product");

function configure(input,previous,check){
  check(Array.isArray(input)&&input.length>0&&input.length<=12,"Choose 1 to 12 packs.");
  const seen=new Set();
  return input.map(p=>{
    const {style,grams,yieldPercent,basePaise,feePaise,minutes,packagingPaise=0,labourPaise=0}=p||{};
    check(["Whole","Peeled","Sliced","Diced","Chopped","Grated"].includes(style)&&
      [grams,yieldPercent,basePaise,feePaise,minutes].every(Number.isSafeInteger)&&
      grams>0&&grams<=25000&&yieldPercent>=1&&yieldPercent<=100&&
      basePaise>0&&feePaise>=0&&basePaise+feePaise<=100000000&&minutes>=0&&minutes<=240,
      "Check cut, net weight, yield, preparation time and price.");
    check([packagingPaise,labourPaise].every(v=>Number.isSafeInteger(v)&&v>=0&&v<=100000000),"Invalid packing or labour cost.");
    check(style!=="Whole"||(yieldPercent===100&&!feePaise&&!minutes),"Whole packs cannot include cutting.");
    const {bulkMin=0,bulkOffPaise=0}=p;
    check(Number.isSafeInteger(bulkMin)&&Number.isSafeInteger(bulkOffPaise)&&
      ((bulkMin===0&&bulkOffPaise===0)||(bulkMin>=2&&bulkMin<=99&&bulkOffPaise>0&&bulkOffPaise<basePaise)),
      "Enter a bulk quantity of 2–99 and a discount below the base price, or set both to zero.");
    const key=style+"/"+grams;
    check(!seen.has(key),"Duplicate weight and cut.");
    seen.add(key);
    const old=previous?.find(v=>v.style===style&&v.grams===grams);
    return {bulkMin,bulkOffPaise,_id:old?._id||new mongoose.Types.ObjectId(),style,grams,yieldPercent,basePaise,feePaise,minutes,packagingPaise,labourPaise};
  });
}
function offer(rate,stock,optionId){
  if(!rate||!stock)return null;
  if(stock.stockUnit==="PIECE")return optionId?null:{
    stock:stock.quantityOnHand,price:rate.sellingPaise/100,originalPrice:rate.mrpPaise/100};
  if(stock.stockUnit!=="GRAM")return null;
  const packs=(rate.packs||[]).map(p=>{
    const rawGrams=Math.ceil(p.grams*100/p.yieldPercent);
    return {bulkMin:p.bulkMin||0,bulkOffPaise:p.bulkOffPaise||0,id:String(p._id),unit:p.style+" / "+p.grams+" g",price:(p.basePaise+p.feePaise)/100,
      originalPrice:0,stock:Math.floor(stock.quantityOnHand/rawGrams),cuttingPaise:p.feePaise,
      minutes:p.minutes,rawGrams,netGrams:p.grams};
  }).filter(p=>p.stock>0);
  if(optionId)return packs.find(p=>p.id===optionId)||null;
  if(!packs.length)return null;
  const options=packs.map(({id,unit,price,stock,cuttingPaise,minutes,bulkMin,bulkOffPaise})=>({id,unit,price,stock,cuttingPaise,minutes,bulkMin,bulkOffPaise}));
  return {packs:options,unit:options[0].unit,stock:options[0].stock,price:options[0].price,originalPrice:0};
}
async function lookup(ids,session=null){
  // V146_FAST_PACK_LOOKUP
  const options=new Map();

  if(!ids.length) return options;

  const requested=new Set(ids);

  const rates=await Price.find({
    "packs._id":{$in:[...requested]},
    variantId:null
  }).select("packs._id productId branchId")
    .session(session).lean();
  for(const rate of rates)for(const pack of rate.packs){
    const id=String(pack._id);
    if(requested.has(id))options.set(id,rate);
  }
  return options;
}
async function products(ids,session){
  const options=await lookup(ids,session);
  const parents=ids.map(id=>options.get(id)?.productId||id);
  const rows=await Product.find({_id:{$in:parents},isActive:true})
    .select("name image price originalPrice stock unit sku hsn catalogBranch").session(session).lean();
  const map=new Map(rows.map(p=>[String(p._id),p]));
  return ids.flatMap(id=>{
    const option=options.get(id);
    const p=map.get(String(option?.productId||id));
    if(!p)return [];
    if(!option)return [p];
    if(p.catalogBranch)return [];
    return [{...p,_id:id,rawProductId:p._id,catalogBranch:option.branchId,optionId:id}];
  });
}
function packPrice(product,quantity){
  const price=product?.price||0;
  if(!product?.optionId || !product.bulkMin || quantity<product.bulkMin)
    return {price,originalPrice:product?.originalPrice||0};
  return {price:(Math.round(price*100)-product.bulkOffPaise)/100,originalPrice:price,bulkSavingPaise:product.bulkOffPaise};
}
module.exports={packPrice,configure,offer,lookup,products};
