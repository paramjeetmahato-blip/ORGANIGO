"use strict";
// Internal costing primitives. No database writes or journal posting.
// Costs are integer paise; physical units are whole GRAM/MILLILITRE/PIECE.
const whole=n=>Number.isSafeInteger(n)&&n>=0;
const positive=n=>whole(n)&&n>0;
const units=new Set(["GRAM","MILLILITRE","PIECE"]);
const oid=s=>typeof s==="string"&&/^[a-f0-9]{24}$/.test(s);
const fail=message=>{throw Object.assign(Error(message),{clientStatus:409});};
function position(quantity,totalPaise){
 if(!whole(quantity)||!whole(totalPaise)||(!quantity&&totalPaise))fail("Invalid inventory carrying balance.");
}
function safeAdd(a,b){
 const n=BigInt(a)+BigInt(b);
 if(n>BigInt(Number.MAX_SAFE_INTEGER))fail("Inventory balance exceeds safe integer range.");
 return Number(n);
}
// Reserve moving weighted-average carrying value, rounded down once per
// aggregated inventory item. The final outbound quantity takes every remaining paise.
function allocate(quantity,totalPaise,outboundQuantity){
 position(quantity,totalPaise);
 if(!positive(outboundQuantity)||outboundQuantity>quantity)fail("Requested quantity exceeds available costed stock.");
 const amountPaise=Number(BigInt(totalPaise)*BigInt(outboundQuantity)/BigInt(quantity));
 return {allocation:{quantity:outboundQuantity,amountPaise},remaining:{quantity:quantity-outboundQuantity,totalPaise:totalPaise-amountPaise}};
}
// On cancellation restore the immutable original reservation value, not the
// latest weighted-average rate. The caller must enforce one-time lifecycle state.
function restore(quantity,totalPaise,allocation){
 position(quantity,totalPaise);
 if(!allocation||!positive(allocation.quantity)||!whole(allocation.amountPaise))fail("Invalid original cost allocation.");
 return {quantity:safeAdd(quantity,allocation.quantity),totalPaise:safeAdd(totalPaise,allocation.amountPaise)};
}
// Presentation rate only. Never use this rounded rate in a ledger posting.
function displayRate(quantity,totalPaise,unit){
 position(quantity,totalPaise);
 if(!units.has(unit))fail("Invalid inventory unit.");
 const scale=unit==="PIECE"?1n:1000n;
 if(!quantity)return {unit:unit==="GRAM"?"kg":unit==="MILLILITRE"?"litre":"piece",paise:null};
 const denominator=BigInt(quantity),numerator=BigInt(totalPaise)*scale;
 return {unit:unit==="GRAM"?"kg":unit==="MILLILITRE"?"litre":"piece",paise:String((2n*numerator+denominator)/(2n*denominator))};
}
// Same base-unit transformation as the current commerce.moveStock contract.
// Only consume already validated, server-derived item snapshots.
function groupOrderQuantities(items){
 if(!Array.isArray(items)||!items.length||items.length>500)fail("Invalid order item count.");
 const groups=new Map();
 for(const item of items){
  if(!item||!positive(item.quantity))fail("Invalid order quantity.");
  const raw=item.rawProductId!=null;
  const productId=String(raw?item.rawProductId:item.productId);
  const unit=raw?"GRAM":"PIECE";
  if(!oid(productId)||raw&&!positive(item.rawGrams)||!raw&&item.rawGrams!=null)fail("Invalid order stock identity.");
  const amount=BigInt(item.quantity)*BigInt(raw?item.rawGrams:1);
  if(amount>BigInt(Number.MAX_SAFE_INTEGER))fail("Order base quantity exceeds safe range.");
  const prev=groups.get(productId);
  if(prev&&prev.unit!==unit)fail("Conflicting base units for a product.");
  groups.set(productId,{productId,unit,quantity:safeAdd(prev?.quantity??0,Number(amount))});
 }
 return [...groups.values()].sort((a,b)=>a.productId.localeCompare(b.productId));
}
module.exports={allocate,restore,displayRate,groupOrderQuantities};
