// Mounted after protect and authorize("superadmin") on the organization router.
const router = require("express").Router();
const mongoose = require("mongoose");
const crypto = require("node:crypto");
const Organization = require("../models/Organization");
const { validateOrganizationProfile } = require("../utils/organizationProfilePolicy");
const { recordSecurityEvent } = require("../utils/securityAuditService");

const records = () => mongoose.connection.db.collection("companysettings");
const singleton = { _id: "platform-company" };
const patterns = {
  gstin: /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/,
  pan: /^[A-Z]{5}[0-9]{4}[A-Z]$/,
  fssai: /^[0-9]{14}$/,
  account: /^[0-9]{6,24}$/,
  ifsc: /^[A-Z]{4}0[A-Z0-9]{6}$/
};
function key() {
  const value = process.env.COMPANY_SETTINGS_KEY;
  return /^[a-fA-F0-9]{64}$/.test(value || "") &&
    ![process.env.JWT_SECRET, process.env.ADMIN_TOTP_ENCRYPTION_KEY].includes(value)
    ? Buffer.from(value, "hex") : null;
}
function seal(value, field) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(Buffer.from("company:v1:" + field));
  const data = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return Buffer.concat([iv, data, cipher.getAuthTag()]).toString("base64");
}
function readPrivate(row) {
  const values = {};
  for (const [field, entry] of Object.entries(row?.privateFields || {})) {
    const bytes = Buffer.from(entry, "base64");
    const decipher = crypto.createDecipheriv("aes-256-gcm", key(), bytes.subarray(0,12));
    decipher.setAAD(Buffer.from("company:v1:" + field));
    decipher.setAuthTag(bytes.subarray(-16));
    values[field] = Buffer.concat([decipher.update(bytes.subarray(12,-16)), decipher.final()]).toString();
  }
  return values;
}
function fail(status, message) {
  throw Object.assign(new Error(message), { companyStatus:status });
}
function allowed(obj, fields) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj) ||
    Object.keys(obj).some(k => !fields.includes(k))) fail(400,"Unexpected company fields.");
}
function prepare(body, previous) {
  allowed(body, ["action","version","profile","invoicePrefix","documents","privateFields"]);
  const { action, version, profile, invoicePrefix, documents, privateFields } = body;
  if (!Number.isSafeInteger(version) || version < 0) fail(400,"Invalid revision.");
  if (version !== (previous?.version ?? 0)) fail(409,"Company changed. Reload before editing.");
  if (previous?.organizationId ? action !== "settings" || profile !== undefined :
      !["draft","create"].includes(action)) fail(409,"Reload company setup.");
  if (typeof invoicePrefix !== "string" || !/^[A-Z][A-Z0-9-]{0,11}$/.test(invoicePrefix))
    fail(400,"Use 1–12 letters, digits or hyphens starting with a letter for the invoice prefix.");
  allowed(documents, ["registration","tax","food","bank"]);
  if (Object.keys(documents).length !== 4 || Object.values(documents).some(v=>typeof v!=="boolean"))
    fail(400,"Invalid document checklist.");
  allowed(privateFields,Object.keys(patterns));
  const values = readPrivate(previous);
  for (const [field,value] of Object.entries(privateFields)) {
    if (!key()) fail(503,"Configure the company settings key first.");
    if (typeof value !== "string" || value.length > 32 || !patterns[field].test(value))
      fail(400,"Check the " + field.toUpperCase() + " format.");
    values[field] = value;
  }
  if (values.gstin && values.pan && values.gstin.slice(2,12)!==values.pan)
    fail(400,"GSTIN and PAN do not match.");
  if (action!=="draft" && Boolean(values.account)!==Boolean(values.ifsc))
    fail(400,"Enter both bank account and IFSC, or leave both empty.");
  const row = { ...singleton, version:version+1, invoicePrefix, documents,
    privateFields:Object.fromEntries(Object.entries(values).map(([k,v])=>[k,seal(v,k)])),
    updatedAt:new Date() };
  if (previous?.organizationId) {
    row.organizationId = previous.organizationId;
  } else {
    let clean;
    try { clean = validateOrganizationProfile(profile); }
    catch { fail(400,"Check business name, contact details and address."); }
    if (!clean.businessName || !clean.businessType) fail(400,"Enter a business name and type.");
    const address = {};
    const basic = {};
    for (const [k,v] of Object.entries(clean)) {
      if (k.startsWith("address.")) address[k.slice(8)]=v;
      else basic[k]=v;
    }
    if (action==="create" && (!basic.phone ||
        ["addressLine","city","district","state","pincode"].some(k=>!address[k])))
      fail(400,"Add a business mobile number and complete the registered address.");
    row.profile = {...basic,address:{...address,country:"India"}};
  }
  return row;
}
function view(row) {
  const masks = Object.fromEntries(Object.entries(readPrivate(row)).map(([k,v])=>[k,"•••• "+v.slice(-4)]));
  return { success:true, version:row?.version ?? 0, profile:row?.profile,
    organizationId:row?.organizationId, invoicePrefix:row?.invoicePrefix ?? "INV",
    documents:row?.documents, masks, secureFieldsEnabled:Boolean(key()), updatedAt:row?.updatedAt };
}
function problem(res,e) {
  const conflict = e.code===11000;
  return res.status(e.companyStatus || (conflict?409:503)).json({success:false,
    message:e.companyStatus?e.message:conflict?"Company already exists. Reload.":"Company setup unavailable. Check configuration and reload."});
}
router.use((req,res,next)=>{
  res.set("Cache-Control","no-store");
  if (req.user?.role!=="superadmin" || req.user.portal!=="super-admin" || !req.user.userId)
    return res.status(403).json({success:false,message:"Super Admin required."});
  next();
});
router.get("/",async(req,res)=>{
  try { res.json(view(await records().findOne(singleton))); }
  catch(e){ problem(res,e); }
});
router.put("/",async(req,res)=>{
  try {
    const result=await mongoose.connection.transaction(async session=>{
      const prev=await records().findOne(singleton,{session});
      const row=prepare(req.body,prev);
      const creating=req.body.action==="create";
      if(creating){
        const [org]=await Organization.create([{
          ...row.profile, organizationCode:"ORG-"+crypto.randomBytes(8).toString("hex").toUpperCase(),
          ownerId:null, approvalStatus:"PENDING", isActive:false,
          marketplaceEnabled:false, onlineStoreEnabled:false
        }],{session});
        row.organizationId=org._id;
        delete row.profile;
      }
      if(prev){
        const result=await records().replaceOne({...singleton,version:prev.version},row,{session});
        if(result.matchedCount!==1) fail(409,"Company changed. Reload.");
      }else await records().insertOne(row,{session});
      await recordSecurityEvent({
        actorId:req.user.userId, actorRole:"superadmin", targetId:row.organizationId || null,
        event:creating?"COMPANY_CREATED":row.organizationId?"COMPANY_SETTINGS_UPDATED":"COMPANY_DRAFT_SAVED",
        outcome:"SUCCESS", reasonCode:"SETTINGS_UPDATED"
      },req,session);
      return view(row);
    });
    res.status(req.body.action==="create"?201:200).json(result);
  } catch(e){ problem(res,e); }
});
module.exports=router;
