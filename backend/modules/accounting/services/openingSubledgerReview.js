"use strict";
const crypto=require("node:crypto");
const MAX_ROWS=500;
const fail=(message,status=400)=>{throw Object.assign(Error(message),{clientStatus:status});};
const id=s=>typeof s==="string"&&/^[a-f0-9]{24}$/.test(s);
function exact(o,fields){return !!o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).sort().join(",")===fields;}
function paise(value){
 if(typeof value!=="string"||!/^\d{1,11}(\.\d{1,2})?$/.test(value))fail("Use a verified carrying value in rupees, up to two decimals.");
 const [whole,frac=""]=value.split(".");
 const n=BigInt(whole)*100n+BigInt(frac.padEnd(2,"0"));
 if(n<=0n||n>BigInt(Number.MAX_SAFE_INTEGER))fail("Carrying value must be positive and exact.");
 return n;
}
function stockSnapshot(rows,products,branches){
 const productMap=new Map(products.map(p=>[String(p._id),p]));
 const branchMap=new Map(branches.map(b=>[String(b._id),b]));
 const result=rows.map(r=>{
  const p=productMap.get(String(r.productId)),b=branchMap.get(String(r.branchId));
  const goodQuantity=Number.isSafeInteger(r.quantityOnHand)&&r.quantityOnHand>0;
  const unit=["GRAM","MILLILITRE","PIECE"].includes(r.stockUnit);
  const approved=p?.sellerType==="ORGANIGO"&&!p?.catalogBranch&&!p?.requestedBranch;
  const variantOk=!r.variantId||p?.variants?.some(v=>String(v._id)===String(r.variantId));
  return {id:String(r._id),branchId:String(r.branchId),productId:String(r.productId),variantId:r.variantId?String(r.variantId):null,
   branch:b?.branchName||"Unknown branch",product:p?.name||"Unknown product",
   quantity:String(r.quantityOnHand),unit:r.stockUnit||"",active:r.isActive===true&&b?.isActive===true,
   revision:r.updatedAt instanceof Date?r.updatedAt.toISOString():null,
   eligible:!!(goodQuantity&&unit&&approved&&variantOk&&b?.branchType==="OWN"&&r.updatedAt instanceof Date)};
 }).sort((a,b)=>a.id.localeCompare(b.id));
 const key=crypto.createHash("sha256").update(JSON.stringify(result)).digest("hex");
 return {rows:result,key,truncated:rows.length>MAX_ROWS};
}
function review(input,snapshot,companyId){
 if(!exact(input,"companyId,snapshotKey,values")||!id(input.companyId)||input.companyId!==String(companyId)||
   typeof input.snapshotKey!=="string"||!/^[a-f0-9]{64}$/.test(input.snapshotKey)||!Array.isArray(input.values)||input.values.length>MAX_ROWS)fail("Invalid inventory review.");
 if(input.snapshotKey!==snapshot.key)fail("Stock snapshot changed; refresh and review again.",409);
 if(snapshot.truncated||snapshot.rows.some(r=>!r.eligible))fail("Stock contains unresolved ownership, units, variants or excessive rows. Cannot reconcile.",409);
 if(input.values.length!==snapshot.rows.length||!snapshot.rows.length)fail("Enter a verified value for every positive stock record.");
 const known=new Set(snapshot.rows.map(r=>r.id)),seen=new Set();
 let total=0n;
 for(const v of input.values){
  if(!exact(v,"inventoryId,value")||!id(v.inventoryId)||!known.has(v.inventoryId)||seen.has(v.inventoryId))fail("Unknown or duplicate inventory record.");
  seen.add(v.inventoryId);total+=paise(v.value);
 }
 if(total>BigInt(Number.MAX_SAFE_INTEGER))fail("Total carrying value exceeds supported limit.");
 return {success:true,reviewOnly:true,companyId:String(companyId),snapshotKey:snapshot.key,rowCount:seen.size,inventoryValuePaise:String(total),postingAllowed:false};
}
async function read(connection,companyId,session){
 const db=connection.db;
 const opt={session,maxTimeMS:10000};
 const branches=await db.collection("branches").find({organizationId:companyId,branchType:"OWN"},{...opt,projection:{_id:1,branchName:1,branchType:1,isActive:1}}).limit(MAX_ROWS+1).toArray();
 const branchIds=branches.map(b=>b._id);
 const rows=await db.collection("inventories").find({organizationId:companyId,branchId:{$in:branchIds},quantityOnHand:{$ne:0}},
  {...opt,projection:{_id:1,branchId:1,productId:1,variantId:1,quantityOnHand:1,stockUnit:1,isActive:1,updatedAt:1}})
  .sort({_id:1}).limit(MAX_ROWS+1).toArray();
 const products=await db.collection("products").find({_id:{$in:rows.map(r=>r.productId)}},{...opt,projection:{_id:1,name:1,sellerType:1,catalogBranch:1,requestedBranch:1,"variants._id":1}}).toArray();
 const snapshot=stockSnapshot(rows,products,branches);
 snapshot.truncated ||= branches.length>MAX_ROWS;
 // Separate candidate counts, never combine or book legacy balances.
 const otherBranchStockRecords=await db.collection("inventories").countDocuments({organizationId:companyId,branchId:{$nin:branchIds},quantityOnHand:{$ne:0}},opt);
 const supplierOpeningRecords=await db.collection("suppliers").countDocuments({organizationId:companyId,openingBalance:{$ne:0,$exists:true}},opt);
 const receivedPurchaseDues=await db.collection("purchases").countDocuments({organizationId:companyId,branchId:{$in:branchIds},status:"RECEIVED",dueAmount:{$gt:0}},opt);
 const unbilledRows=await db.collection("goodsreceipts").aggregate([
  {$match:{organizationId:companyId}},{$lookup:{from:"purchaseinvoices",localField:"_id",foreignField:"_id",as:"invoices"}},
  {$match:{invoices:{$not:{$elemMatch:{organizationId:companyId}}}}},{$count:"count"}
 ],opt).toArray();
 const unbilledGoodsReceipts=unbilledRows[0]?.count??0;
 const deliveredPaymentExceptions=await db.collection("orders").countDocuments({"store.organizationId":companyId,"store.branchId":{$in:branchIds},status:"Delivered",$or:[{paymentStatus:{$ne:"Paid"}},{paidAt:null}]},opt);
 return {snapshot,signals:{otherBranchStockRecords,supplierOpeningRecords,receivedPurchaseDues,unbilledGoodsReceipts,deliveredPaymentExceptions,gstStatus:"REGISTRATION_WISE_EVIDENCE_REQUIRED"}};
}
module.exports={MAX_ROWS,stockSnapshot,review,read};
