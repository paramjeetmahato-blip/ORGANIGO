"use strict";
const crypto = require("node:crypto");
const mongoose = require("mongoose");
const {validateRequestKey} = require("./financeReference");
const Supplier = require("../../../models/Supplier");
const Purchase = require("../../../models/Purchase");
const GoodsReceipt = require("../models/GoodsReceipt");
const fail = (message, clientStatus=400) => {throw Object.assign(Error(message),{clientStatus});};
const isId = value => typeof value==="string" && /^[a-f0-9]{24}$/.test(value);
const id = value => {if(!isId(value))fail("Invalid record identifier.");return new mongoose.Types.ObjectId(value);};
const types = ["WHOLESALER","FARMER","DISTRIBUTOR","MANUFACTURER","LOCAL_VENDOR","OTHER"];
const units = ["GRAM","MILLILITRE","PIECE"];
const digest = value => crypto.createHash("sha256").update(JSON.stringify(value)).digest("hex");
function fields(input, keys){
 if(!input||typeof input!=="object"||Array.isArray(input)||Object.keys(input).length!==keys.length||keys.some(k=>!Object.hasOwn(input,k)))fail("Unexpected procurement fields.");
}
function text(value,min,max){
 if(typeof value!=="string"||/[\x00-\x1f\x7f]/.test(value))fail("Invalid text.");
 const result=value.normalize("NFKC").trim().replace(/ +/g," ");
 if(result.length<min||result.length>max)fail("Invalid text length.");
 return result;
}
function common(input,companyId){
 if(!isId(input.companyId)||input.companyId!==String(companyId))fail("Company changed. Refresh before saving.",409);
 if(!validateRequestKey(input.requestKey))fail("Invalid request key.");
 return input.requestKey.toLowerCase();
}
function supplierInput(input,companyId){
 fields(input,["companyId","requestKey","name","type","phone"]);
 const key=common(input,companyId);
 const name=text(input.name,2,120);
 if(!types.includes(input.type)||typeof input.phone!=="string"||!/^(?:\+?[0-9]{7,15})?$/.test(input.phone))fail("Invalid supplier type or phone.");
 const meta={name,type:input.type,phone:input.phone};
 return {key,...meta,fingerprint:digest(meta)};
}
function paise(value){
 if(typeof value!=="string"||! /^(?:0|[1-9][0-9]{0,9})(?:\.[0-9]{1,2})?$/.test(value))fail("Enter an exact amount in INR (maximum two decimals).");
 const [whole,fraction=""]=value.split(".");
 const amount=BigInt(whole)*100n+BigInt(fraction.padEnd(2,"0"));
 if(amount<=0n||amount>100000000000n)fail("Amount outside permitted range.");
 return Number(amount);
}
function draftInput(input,companyId){
 fields(input,["companyId","requestKey","supplierId","branchId","lines","notes"]);
 const key=common(input,companyId);
 if(!isId(input.supplierId)||!isId(input.branchId)||!Array.isArray(input.lines)||!input.lines.length||input.lines.length>50)fail("Select supplier, own branch and 1–50 items.");
 const seen=new Set();
 const lines=input.lines.map(row=>{
  fields(row,["inventoryId","quantity","amount"]);
  if(!isId(row.inventoryId)||seen.has(row.inventoryId)||typeof row.quantity!=="string"||! /^[1-9][0-9]{0,8}$/.test(row.quantity))fail("Use distinct stock records and positive whole base units.");
  seen.add(row.inventoryId);
  return {inventoryId:row.inventoryId,quantity:Number(row.quantity),amountPaise:paise(row.amount)};
 });
 const totalPaise=lines.reduce((sum,row)=>sum+row.amountPaise,0);
 if(!Number.isSafeInteger(totalPaise)||totalPaise>100000000000)fail("Draft total outside permitted range.");
 const meta={supplierId:input.supplierId,branchId:input.branchId,lines,notes:text(input.notes,0,250),totalPaise};
 return {key,...meta,fingerprint:digest(meta)};
}
function code(prefix,companyId,key){return prefix+"-"+digest([String(companyId),key]).slice(0,24).toUpperCase();}
function scoped(session){if(!session?.inTransaction())fail("Protected transaction required.",503);}
function supplierView(row){return {id:String(row._id),code:row.supplierCode||"",name:row.supplierName,type:row.supplierType,phone:row.phone||"",active:row.isActive===true};}
function draftView(row,receipt=null,invoice=null,paid=0n,returned=0n){return {id:String(row._id),number:row.purchaseNumber,supplierId:String(row.supplierId),branchId:String(row.branchId),status:receipt?"STOCK_RECEIVED":row.status,receipt:receipt?{number:receipt.number,receivedAt:receipt.receivedAt,financialStatus:invoice?"INVOICE_POSTED":"INVOICE_NOT_POSTED",invoice:invoice?require("./purchaseInvoice").view(invoice,paid,returned):null}:null,totalPaise:row.draftTotalPaise,createdAt:row.createdAt,itemCount:row.items.length,items:row.items.map(item=>({inventoryId:String(item.inventoryId),name:item.productName,quantity:item.baseQuantity,unit:item.baseUnit,amountPaise:item.draftAmountPaise}))};}
async function saveSupplier(companyId,actor,input,session,audit){
 scoped(session);
 const data=supplierInput(input,companyId);
 const supplierCode=code("SUP",companyId,data.key);
 const existing=await Supplier.findOne({organizationId:companyId,supplierCode}).select("+procurementFingerprint").session(session).maxTimeMS(10000);
 if(existing){
  if(existing.procurementFingerprint!==data.fingerprint)fail("Request key already used with different supplier details.",409);
  return {supplier:supplierView(existing),reused:true};
 }
 if(await Supplier.exists({organizationId:companyId,supplierName:data.name}).collation({locale:"en",strength:2}).session(session).maxTimeMS(10000))fail("Supplier name already exists. Select the existing supplier.",409);
 const [row]=await Supplier.create([{organizationId:companyId,supplierCode,supplierName:data.name,supplierType:data.type,phone:data.phone,openingBalance:0,isActive:true,procurementFingerprint:data.fingerprint}],{session});
 await audit(row._id,"COMPANY_SUPPLIER_CREATED");
 return {supplier:supplierView(row),reused:false};
}
async function branch(db,companyId,branchId,session){
 const row=await db.collection("branches").findOne({_id:id(branchId),organizationId:companyId,branchType:"OWN",isActive:true},{session,projection:{_id:1,branchName:1},maxTimeMS:10000});
 if(!row)fail("Select an active own-company branch.",409);
 return row;
}
function inventoryPipeline(companyId,branchId,cursor=null,inventoryIds=null){
 const match={organizationId:companyId,branchId,variantId:null,isActive:true,stockUnit:{$in:units}};
 if(cursor)match._id={$gt:cursor};
 if(inventoryIds)match._id={$in:inventoryIds};
 return [{$match:match},{$sort:{_id:1}},{$lookup:{from:"products",localField:"productId",foreignField:"_id",as:"product"}},{$unwind:"$product"},{$match:{"product.isActive":true,"product.sellerType":"ORGANIGO",$or:[{"product.catalogBranch":null},{"product.catalogBranch":branchId}]}},{$project:{_id:1,productId:1,stockUnit:1,name:"$product.name"}}];
}
async function saveDraft(db,companyId,actor,input,session,audit){
 scoped(session);
 const data=draftInput(input,companyId);
 const purchaseNumber=code("PD",companyId,data.key);
 const existing=await Purchase.findOne({organizationId:companyId,purchaseNumber}).select("+draftFingerprint").session(session).maxTimeMS(10000);
 if(existing){
  if(existing.draftFingerprint!==data.fingerprint||existing.draftTotalPaise===undefined)fail("Request key already used with different draft details.",409);
  const receipt=await GoodsReceipt.findOne({_id:existing._id,organizationId:companyId}).session(session).lean();
  const invoice=receipt?await require("../models/PurchaseInvoice").findOne({_id:existing._id,organizationId:companyId}).session(session).lean():null;
  const paid=invoice?await require("./supplierPayment").paidMap(companyId,[invoice],session):new Map();
  const returned=invoice?await require("./purchaseReturn").stateMap(companyId,[invoice],session):new Map();
  return {draft:draftView(existing,receipt,invoice,paid.get(String(existing._id)),returned.get(String(existing._id))?.total),reused:true};
 }
 const supplier=await Supplier.findOne({_id:id(data.supplierId),organizationId:companyId,isActive:true}).select("_id").session(session).maxTimeMS(10000);
 if(!supplier)fail("Supplier unavailable in this company.",409);
 const store=await branch(db,companyId,data.branchId,session);
 const inventory=await db.collection("inventories").aggregate(inventoryPipeline(companyId,store._id,null,data.lines.map(row=>id(row.inventoryId))),{session,maxTimeMS:10000}).toArray();
 const records=new Map(inventory.map(row=>[String(row._id),row]));
 if(records.size!==data.lines.length)fail("Stock listing unavailable or not eligible in this branch.",409);
 const items=data.lines.map(line=>{
  const record=records.get(line.inventoryId);
  return {productId:record.productId,variantId:null,inventoryId:record._id,productName:record.name,quantity:line.quantity,unit:record.stockUnit,baseQuantity:line.quantity,baseUnit:record.stockUnit,
   purchaseRate:line.amountPaise/(100*line.quantity),totalAmount:line.amountPaise/100,draftAmountPaise:line.amountPaise};
 });
 const [row]=await Purchase.create([{organizationId:companyId,branchId:store._id,supplierId:supplier._id,purchaseNumber,purchaseDate:new Date(),items,
  subtotal:data.totalPaise/100,totalAmount:data.totalPaise/100,discount:0,taxAmount:0,transportCharge:0,otherCharges:0,
  paidAmount:0,dueAmount:0,paymentStatus:"UNPAID",paymentMethod:"CREDIT",status:"DRAFT",notes:data.notes,createdBy:actor,draftFingerprint:data.fingerprint,draftTotalPaise:data.totalPaise}],{session});
 await audit(row._id,"COMPANY_PURCHASE_DRAFT_CREATED");
 return {draft:draftView(row),reused:false};
}
async function list(db,companyId,kind,query,session){
 scoped(session);
 if(!["suppliers","branches","items","drafts"].includes(kind)||Object.keys(query).some(k=>!["after",...(kind==="items"?["branchId"]:[])].includes(k)))fail("Invalid procurement filters.");
 const cursor=Object.hasOwn(query,"after")?id(query.after):null;
 let rows,view;
 if(kind==="items"){
  const store=await branch(db,companyId,query.branchId,session);
  rows=await db.collection("inventories").aggregate([...inventoryPipeline(companyId,store._id,cursor),{$limit:51}],{session,maxTimeMS:10000}).toArray();
  view=row=>({id:String(row._id),productId:String(row.productId),name:row.name,unit:row.stockUnit});
 }else{
  const filter={organizationId:companyId,...(cursor?{_id:{$gt:cursor}}:{})};
  let projection,collection;
  if(kind==="suppliers"){collection="suppliers";projection={supplierCode:1,supplierName:1,supplierType:1,phone:1,isActive:1};view=supplierView;}
  else if(kind==="branches"){collection="branches";Object.assign(filter,{branchType:"OWN",isActive:true});projection={branchName:1};view=row=>({id:String(row._id),name:row.branchName});}
  else {collection="purchases";Object.assign(filter,{draftTotalPaise:{$type:"number"}});projection={purchaseNumber:1,supplierId:1,branchId:1,status:1,draftTotalPaise:1,createdAt:1,items:1};view=draftView;}
  rows=await db.collection(collection).find(filter,{session,projection,maxTimeMS:10000}).sort({_id:1}).limit(51).toArray();
 }
 if(kind==="drafts"){
  const receipts=await GoodsReceipt.find({organizationId:companyId,_id:{$in:rows.slice(0,50).map(row=>row._id)}})
   .select("number receivedAt").session(session).lean();
  const byId=new Map(receipts.map(row=>[String(row._id),row]));
  const invoices=await require("../models/PurchaseInvoice").find({organizationId:companyId,_id:{$in:rows.slice(0,50).map(row=>row._id)}}).session(session).lean();
  const billed=new Map(invoices.map(row=>[String(row._id),row]));
  const paid=await require("./supplierPayment").paidMap(companyId,invoices,session);
  const returned=await require("./purchaseReturn").stateMap(companyId,invoices,session);
  view=row=>draftView(row,byId.get(String(row._id)),billed.get(String(row._id)),paid.get(String(row._id)),returned.get(String(row._id))?.total);
 }
 return {rows:rows.slice(0,50).map(view),next:rows.length>50?String(rows[49]._id):null,...(kind==="drafts"?{invoicePostingEnabled:require("./purchaseInvoice").enabled()}: {})};
}
module.exports={supplierInput,draftInput,paise,code,inventoryPipeline,saveSupplier,saveDraft,list,types};
