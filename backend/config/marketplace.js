const {createHash} = require("node:crypto");
const commerce = require("./commerce");
const Branch = require("../models/Branch");
const Organization = require("../models/Organization");
const Price = require("../models/StorePrice");
const Inventory = require("../modules/inventory/models/Inventory");
const fresh = require("./freshPacks");
const {calculateDistance} = require("./delivery");
const {businessId} = require("../utils/businessId");
const {check} = commerce;

function validLocation(point) {
  return Number.isFinite(point?.latitude) && Number.isFinite(point?.longitude) &&
    Math.abs(point.latitude)<=90 && Math.abs(point.longitude)<=180;
}

async function published(session=null) {
  const branches = await Branch.find({isActive:true,marketplaceEnabled:true})
    .select("organizationId branchName branchCode location deliveryRadiusKm address branchType vendorCategory vendorStatus vendorExpiry +vendorSchedule")
    .session(session).lean();
  if (!branches.length) return [];
  const approved = await Organization.find({_id:{$in:branches.map(b=>b.organizationId)},
    approvalStatus:"APPROVED",isActive:true,onlineStoreEnabled:true}).select("_id").session(session).lean();
  const ids = new Set(approved.map(o=>String(o._id)));
  return branches.filter(b=>require("./vendorAvailability")(b) && ids.has(String(b.organizationId)) && validLocation(b.location) && b.deliveryRadiusKm>0);
}

function locationFromHeaders(req) {
  const lat=req.get("X-Delivery-Lat"), lng=req.get("X-Delivery-Lng");
  if (!lat?.trim() || !lng?.trim()) return null;
  const point={latitude:Number(lat),longitude:Number(lng)};
  return validLocation(point) ? point : null;
}

function nearbyStores(branches, point) {
  if (!validLocation(point)) return [];
  return branches.filter(b=>validLocation(b.location) && Number.isFinite(b.deliveryRadiusKm) && b.deliveryRadiusKm>0)
    .map(b=>({...b,km:calculateDistance(b.location.latitude,b.location.longitude,point.latitude,point.longitude)}))
    .filter(b=>b.km<=b.deliveryRadiusKm)
    .sort((a,b)=>a.km-b.km || String(a._id).localeCompare(String(b._id)));
}

function choose(options, quantity) {
  // One seller per line. Prefer the nearest in-stock source, with deterministic ties.
  return options.filter(o=>o.stock>=quantity).sort((a,b)=>
    a.distance-b.distance || a.price-b.price || a.scope.localeCompare(b.scope))[0];
}

async function resolve(products,shop,point,quantities,session=null,storeId=null,discovery=false) {
  if (!validLocation(point)) return storeId ? [] : null;
  const branches=(await published(session)).filter(b=>String(b._id)!==String(shop.branch?._id));
  if (!branches.length) return storeId ? [] : null;
  const settings=await commerce.delivery(shop,session);
  const distance=(lat,lng)=>calculateDistance(lat,lng,point.latitude,point.longitude);
  const mainKm=distance(settings.hubLatitude,settings.hubLongitude);
  const byParent=new Map();
  for(const p of products){
    const key=String(p.rawProductId||p._id);
    if(!byParent.has(key))byParent.set(key,[]);
    byParent.get(key).push(p);
  }
  const choices=new Map(products.map(p=>[String(p._id),[]]));
  if (!settings.isDeliveryActive) return [];
  if (!discovery && !storeId && mainKm<=settings.deliveryRadiusKm) {
    for (const p of await commerce.catalog(products,shop,session))
      choices.get(String(p._id)).push({scope:shop.scope,branch:shop.branch,price:p.price,stock:p.stock,distance:mainKm,product:p});
  }
  const nearby=nearbyStores(branches,point)
    .filter(b=>
      (!discovery || b.branchType==="PARTNER") &&
      (!storeId || (b.branchType==="PARTNER" &&
      businessId("store",b._id)===storeId)));
  if (nearby.length) {
    const filter={isActive:true,variantId:null,productId:{$in:[...byParent.keys()]},
      branchId:{$in:nearby.map(b=>b._id)}};
    const key=o=>[o.organizationId,o.branchId,o.productId].join("/");
    // V146_PARALLEL_MARKETPLACE
    const stockQuery=Inventory.find({
      ...filter,
      stockUnit:{$in:["PIECE","GRAM"]},
      quantityOnHand:{$gt:0}
    }).session(session).lean();

    const priceQuery=Price.find(filter)
      .session(session).lean();

    let stockRows,priceRows;

    if(session){
      stockRows=await stockQuery;
      priceRows=await priceQuery;
    }else{
      [stockRows,priceRows]=await Promise.all([
        stockQuery,
        priceQuery
      ]);
    }

    const stocks=new Map(
      stockRows.map(s=>[key(s),s])
    );

    const byBranch=new Map(
      nearby.map(b=>[String(b._id),b])
    );

    for(const rate of priceRows){
      const branch=byBranch.get(String(rate.branchId)),stock=stocks.get(key(rate));
      if (!stock || String(branch.organizationId)!==String(rate.organizationId)) continue;
      for(const p of byParent.get(String(rate.productId))||[]){
        if(p.catalogBranch && String(p.catalogBranch)!==String(branch._id))continue;
        const offer=fresh.offer(rate,stock,p.optionId);
        if(!offer || (quantities.size && offer.packs))continue;
        choices.get(String(p._id)).push({scope:businessId("store",branch._id),branch,
          ...offer,offer:p.optionId?{...offer,rawAvailable:stock.quantityOnHand}:offer,distance:branch.km});
      }
    }
  }
  // PARTNER_DISCOVERY_V1
  if (discovery) {
    return products.flatMap(p=>{
      const id=String(p._id);

      return choices.get(id)
        .filter(c=>c.stock>0 &&
          c.branch?.branchType==="PARTNER")
        .map(c=>({
          productId:id,
          storeId:c.scope,
          categoryId:p.categoryId,
          category:p.category,
          image:p.image || p.images?.[0] || "",
          stock:c.stock
        }));
    });
  }

  return products.flatMap(p=>{
    const id=String(p._id);
    const best=choose(choices.get(id).filter(c=>!quantities.size||!c.product?.packs),quantities.get(id)||1);
    if (!best) return [];
    const row=best.product || {...(p.toObject?p.toObject():p),...best.offer,
      stock:best.stock,variants:[],bulkPriceTiers:[],pricingMode:"single",businessId:businessId("product",id)};
    return [{...row,storeId:best.scope,isPartner:best.branch?.branchType==="PARTNER",storeName:best.branch?.branchName||shop.name,sourceBranch:best.branch?._id}];
  });
}

async function discoverPartners(products,shop,point) {
  if (!validLocation(point)) return [];

  return (await resolve(
    products,shop,point,new Map(),
    null,null,true
  )) ?? [];
}

async function catalog(products,shop,point,storeId=null) {
  if (storeId) {
    return (await resolve(products,shop,point,new Map(),null,storeId)) ?? [];
  }
  if (!point) return commerce.catalog(products,shop);
  return (await resolve(products,shop,point,new Map())) ?? commerce.catalog(products,shop);
}

async function selected(items,shop,point,session) {
  const {sellerCartGroups}=require("../utils/sellerCartGroups");
  const groups=sellerCartGroups(items);
  const pinned=groups.some(g=>g.storeId);

  if (!groups.length) return null;

  // Preserve the legacy automatic allocation path.
  if (!pinned) {
    return selectedLegacy(items,shop,point,session);
  }

  const resolved=[];

  for (const group of groups) {
    const quantities=new Map(
      group.items.map(i=>[i.productId,i.quantity])
    );

    const products=await fresh.products(
      [...quantities.keys()],session
    );

    const result=validLocation(point)
      ? await resolve(
          products,shop,point,quantities,
          session,group.storeId
        )
      : [];

    const lookup=new Map(
      (result||[]).map(p=>[String(p._id),p])
    );

    for (const item of group.items) {
      resolved.push({
        item,
        product:lookup.get(item.productId)
      });
    }
  }

  // Combine inventory consumption across all seller groups.
  const needed=new Map();

  for (const {item,product:p} of resolved) {
    if (!p) continue;

    const key=p.storeId+"/"+(p.rawProductId||item.productId);
    const amount=item.quantity*(p.rawProductId?p.rawGrams:1);

    needed.set(key,(needed.get(key)||0)+amount);
  }

  return resolved.map(({item,product:p})=>{
    const {productId,quantity,storeId}=item;

    const key=p
      ? p.storeId+"/"+(p.rawProductId||productId)
      : "";

    const capacity=p
      ? (p.rawProductId?p.rawAvailable:p.stock)
      : 0;

    const available=Boolean(
      p &&
      (!storeId || p.storeId===storeId) &&
      p.stock>=quantity &&
      needed.get(key)<=capacity
    );

    return {
      productId,
      id:productId,
      quantity,
      available,
      stock:p?.stock||0,
      name:p?.name||"Unavailable at selected store",
      unit:p?.unit,
      image:p?.image,
      ...fresh.packPrice(p,quantity),
      requestedStoreId:storeId,
      storeId:p?.storeId||storeId,
      storeName:p?.storeName,
      sourceBranch:p?.sourceBranch
    };
  });
}

async function selectedLegacy(items,shop,point,session) {
  const entries=commerce.normalize(items);
  if (!entries.length || !validLocation(point)) return null;
  const quantities=new Map(entries.map(i=>[i.productId,i.quantity]));
  const products=await fresh.products([...quantities.keys()],session);
  const result=await resolve(products,shop,point,quantities,session);
  if (!result) return null;
  const lookup=new Map(result.map(p=>[String(p._id),p]));
  const needed=new Map();
  for(const {productId,quantity} of entries){
    const p=lookup.get(productId);
    if(!p?.rawProductId)continue;
    const key=p.storeId+"/"+p.rawProductId;
    needed.set(key,(needed.get(key)||0)+quantity*p.rawGrams);
  }
  return entries.map(({productId,quantity})=>{
    const product=lookup.get(productId);
    const available=!!product && (!product.rawProductId ||
      needed.get(product.storeId+"/"+product.rawProductId)<=product.rawAvailable);
    return {productId,id:productId,quantity,available,stock:product?.stock||0,
      name:product?.name||"Unavailable at this address",unit:product?.unit,image:product?.image,
      ...fresh.packPrice(product,quantity),
      storeId:product?.storeId,storeName:product?.storeName,sourceBranch:product?.sourceBranch};
  });
}
async function cartLines(items,shop,point) {
  // Match the Chaibasa preview catalogue. Quotes still require a real address.
  if (items.length && point == null) {
    const settings=await commerce.delivery(shop);
    point={latitude:settings.hubLatitude,longitude:settings.hubLongitude};
  }
  return (await selected(items,shop,point,null)) ?? commerce.lines(items,shop,null,false);
}

function groupLines(rows) {
  const groups=new Map();
  for (const row of rows) {
    check(row.available && row.storeId,"An item is unavailable at this address. Change the address or update your cart.");
    if (!groups.has(row.storeId)) groups.set(row.storeId,[]);
    groups.get(row.storeId).push(row);
  }
  check(groups.size<=8,"Use at most 8 deliveries per checkout.");
  return [...groups.values()].sort((a,b)=>a[0].storeId.localeCompare(b[0].storeId));
}

function combine(groups) {
  check(groups.length>0,"Your cart is empty.");
  const charges={};
  for (const field of ["subtotal","delivery","handling","packing","platform","discount","gst","tip","donation","total"]) {
    charges[field]=groups.reduce((sum,g)=>sum+g.charges[field],0);
    check(Number.isSafeInteger(charges[field]),"Invalid checkout amount.");
  }
  const planId=createHash("sha256").update(JSON.stringify(groups.map(g=>[g.store.code,
    g.rows.map(r=>r.rawProductId?[r.id,r.quantity,r.price,r.rawGrams,r.cuttingPaise,r.minutes]:[r.id,r.quantity,r.price]),g.charges]))).digest("hex");
  return {groups,charges,planId,rows:groups.flatMap(g=>g.displayRows || g.rows),distance:Math.max(...groups.map(g=>g.distance)),
    store:groups.length===1?groups[0].store:{name:groups.length+" separate deliveries"}};
}

async function quote(items,shop,point,extras={},session=null,userId=null) {
  // Use authenticated identity and the checkout transaction, never a flag from the cart.
  const firstOrder=Boolean(userId) && !await require("../models/Order").exists({userId}).session(session);
  check(validLocation(point),"Choose a valid delivery location.");
  const rows=await selected(items,shop,point,session);
  if (!rows) return combine([await commerce.quote(items,shop,point,extras,session,firstOrder)]);
  const batches=groupLines(rows);
  check(batches.length===1 || !extras?.coupon,"Coupons apply to single-store orders only.");
  const groups=[];
  for (const batch of batches) {
    const source=batch[0].storeId===shop.scope ? shop : await commerce.store(session,batch[0].sourceBranch);
    const index=groups.length;
    const tip=extras?.tip??0;
    check(Number.isSafeInteger(tip)&&tip>=0&&tip<=100000,"Invalid delivery tip.");
    const share=Math.floor(tip/batches.length)+(index<tip%batches.length?1:0);
    const group=await commerce.quote(batch,source,point,{...extras,tip:share,donation:index?0:extras?.donation},session,firstOrder && batches.length===1);
    // SELLER_QUOTE_IDENTITY_V2
    const {allocateQuoteRows} =
      require("../utils/allocateQuoteRows");

    group.displayRows = allocateQuoteRows(
      batch,
      group.rows,
      group.store
    );

    groups.push(group);
  }
  return combine(groups);
}
module.exports={nearbyStores,discoverPartners,published,locationFromHeaders,catalog,cartLines,quote,combine,choose,groupLines};
