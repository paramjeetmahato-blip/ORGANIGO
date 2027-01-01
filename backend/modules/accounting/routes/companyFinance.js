const express = require("express");
const mongoose = require("mongoose");
const Journal = require("../models/FinanceJournal");
const {beginPosting,lockCompanyFinance,periodState,cancellationId,totals}=require("../services/postingEngine");

const {
  generateReference,
  validateRequestKey,
  requestFingerprint
} = require("../services/financeReference");
const Account = require("../models/FinanceAccount");
const ledgerRules = require("../services/financeLedgers");
const generalJournal = require("../services/generalJournal");
const openingBalance = require("../services/openingBalance");
const chart = require("../config/chartOfAccounts");
const { assertOwner, assertIndexes } = require("../services/financeJournal");
const { recordSecurityEvent } = require("../../../utils/securityAuditService");
const vault = require("../../../utils/companyVault");
const { open, reject } = vault("finance");
const ownership = vault("ownership");
const db = (name) => mongoose.connection.db.collection(name);
const router = express.Router();
const max = 5 * 1024 * 1024;
const types = ["CAPITAL_IN", "CAPITAL_OUT", "EXPENSE", "MANUAL_INCOME", "FUNDS_TRANSFER"];
const liquid = ["1000", "1010"];
const isId = (id) => typeof id === "string" && /^[a-f0-9]{24}$/.test(id);
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);
const fail = (message) => reject(400, message);
function exact(m, keys) {
  if (
    !m ||
    typeof m !== "object" ||
    Array.isArray(m) ||
    Object.keys(m).length !== keys.length ||
    keys.some((k) => typeof m[k] !== "string")
  )
    fail("Unexpected fields.");
}
function description(s) {
  if (s.trim().length < 5 || s.length > 250 || Array.from(s).some((c) => c.charCodeAt(0) < 32))
    fail("Enter a clear description (5–250 characters).");
  return s.trim();
}
function parse(bytes) {
  if (!Buffer.isBuffer(bytes)) fail("Invalid entry.");
  const end = bytes.indexOf(10);
  if (end < 1 || end > 4096) fail("Invalid entry size.");
  let m;
  try {
    m = JSON.parse(bytes.subarray(0, end).toString());
  } catch {
    fail("Invalid entry.");
  }
  const automatic = m &&
    Object.hasOwn(m, "requestKey");

  const common = [
    "companyId", "source", "fund",
    "category", "person", "amount",
    "description"
  ];

  exact(m, automatic
    ? [...common, "requestKey", "externalReference"]
    : [...common, "reference"]
  );

  if (automatic && !validateRequestKey(m.requestKey)) {
    fail("Invalid transaction request key.");
  }

  const externalReference = automatic
    ? m.externalReference.trim()
    : "";

  if (
    externalReference.length > 100 ||
    /[\x00-\x1F\x7F]/.test(externalReference)
  ) {
    fail("Invalid external reference.");
  }
  const { companyId, source, fund, category, person, amount } = m;
  const reference = automatic
    ? generateReference(companyId)
    : m.reference.trim().toUpperCase();
  if (
    !isId(companyId) ||
    !types.includes(source) ||
    !liquid.includes(fund) ||
    !/^[A-Z0-9][A-Z0-9._/-]{2,63}$/.test(reference)
  )
    fail("Check entry type, account and reference.");
  if (!/^\d{1,11}(\.\d{1,2})?$/.test(amount)) fail("Use rupees with at most two decimals.");
  const [whole, fraction = ""] = amount.split(".");
  const paise = Number(whole + fraction.padEnd(2, "0"));
  if (paise < 1) fail("Enter a positive amount.");
  let debit = fund,
    credit = "3000";
  if (source.startsWith("CAPITAL_")) {
    if (!isId(person) || category) fail("Choose a person from My Company.");
    if (source === "CAPITAL_OUT") [debit, credit] = [credit, debit];
  } else {
    if (person) fail("Only capital entries can include a person.");
    if (source === "FUNDS_TRANSFER") {
      if (category) fail("Invalid transfer.");
      debit = liquid.find((c) => c !== fund);
      credit = fund;
    } else {
      const expense = source === "EXPENSE";
      if (
        !ledgerRules.permittedCategory(source, category, chart)
      )
        fail("Invalid category.");
      if (expense) {
        debit = category;
        credit = fund;
      } else credit = category;
    }
  }
  const pdf = bytes.subarray(end + 1);
  if (pdf.length > max) reject(413, "Maximum PDF size is 5 MB.");
  if (
    pdf.length &&
    (!/^%PDF-[12]\.\d/.test(pdf.subarray(0, 8).toString("latin1")) ||
      !pdf.subarray(-1024).toString("latin1").trimEnd().endsWith("%%EOF"))
  )
    fail("Choose a PDF proof.");
  return {
    companyId,
    reference: automatic
      ? reference
      : "BOOK-" + reference,

    ...(automatic ? {
      requestKey: m.requestKey.toLowerCase(),
      externalReference: externalReference || undefined,
      requestFingerprint: requestFingerprint({
        companyId,
        source,
        fund,
        category,
        person,
        paise,
        description: description(m.description),
        externalReference
      }, pdf)
    } : {}),
    description: description(m.description),
    source,
    person,
    paise,
    debit,
    credit,
    pdf,
  };
}
async function context(actor, session) {
  await assertOwner(actor, session);
  const settings = await db("companysettings").findOne(
    { _id: "platform-company" },
    { session, projection: { organizationId: 1 } },
  );
  const id = settings?.organizationId;
  const org =
    id &&
    (await db("organizations").findOne(
      { _id: id },
      { session, projection: { businessName: 1, isActive: 1, approvalStatus: 1 } },
    ));
  if (!org) reject(409, "Create My Company first.");
  const reg = await db("companyownership").findOne({ _id: id }, { session });
  const people = reg
    ? JSON.parse(ownership.open(reg, "register").toString()).people.map((p) => ({
        id: p.id,
        name: p.name,
        registered: p.paise,
      }))
    : [];
  return {
    id,
    name: org.businessName,
    active: org.isActive === true && org.approvalStatus === "APPROVED",
    people,
  };
}
async function capital(session, id, accountId) {
  // Preserve historical single-contributor postings and separately distribute
  // the exact signed amount of multi-owner opening and reversal vouchers.
  const rows=await Journal.aggregate([
    {$match:{companyId:id,$or:[{contributorId:{$exists:true}},{capitalAccountId:accountId}]}},
    {$unwind:"$lines"},
    {$match:{"lines.accountId":accountId}},
    {$project:{shares:{$cond:[{$isArray:"$capitalAllocations"},
      {$map:{input:"$capitalAllocations",as:"a",in:{person:"$$a.contributorId",net:{$multiply:[{$toDecimal:"$$a.paise"},{$cond:[{$gt:["$lines.debitPaise",0]},1,-1]}]}}}},
      [{person:"$contributorId",net:{$subtract:[{$toDecimal:"$lines.debitPaise"},{$toDecimal:"$lines.creditPaise"}]}}]
    ]}}},
    {$unwind:"$shares"},
    {$group:{_id:"$shares.person",net:{$sum:"$shares.net"}}}
  ]).session(session);
  return new Map(rows.map(r=>[String(r._id),BigInt(r.net.toString())]));
}
function audit(req, id, event, session) {
  return recordSecurityEvent(
    { actorId: req.user.userId, actorRole: "superadmin", event, targetId: id, outcome: "SUCCESS" },
    req,
    session,
  );
}
router.use((req, res, next) => {
  res.set({ "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" });
  if (
    req.user?.role !== "superadmin" ||
    req.user.portal !== "super-admin" ||
    !mongoose.isObjectIdOrHexString(req.user.userId)
  )
    return res.status(403).json({ success: false, message: "Super Admin required." });
  next();
});
function day(s) {
  if (
    typeof s !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(s) ||
    !Number.isFinite(Date.parse(s)) ||
    new Date(s).toISOString().slice(0, 10) !== s
  )
    fail("Invalid date range.");
  return Date.parse(s + "T00:00:00+05:30");
}
router.get(
  "/",
  wrap(async (req, res) => {
    const range = {};
    if (req.query.from || req.query.to) {
      const from = day(req.query.from),
        to = day(req.query.to);
      if (from > to) fail("From must precede To.");
      range.postingDate = { $gte: new Date(from), $lt: new Date(to + 86400000) };
    }
    const result = await mongoose.connection.transaction(async (session) => {
      const ctx = await context(req.user.userId, session);
      const accounts = await Account.find(ledgerRules.scope(ctx.id)).session(session).sort({ code: 1 }).lean();
      const equity = accounts.find((a) => a.code === "3000");
      if (!equity) reject(409, "Initialize the chart of accounts first.");
      const net = await totals(session, { companyId: ctx.id });
      const period = range.postingDate ? await totals(session, { ...range, companyId: ctx.id }) : net;
      const known=new Set(accounts.map(a=>String(a._id)));
      if ([...net.keys(),...period.keys()].some(id=>!known.has(id))) throw Error("Company ledger account unavailable.");
      const byPerson = await capital(session, ctx.id, equity._id);
      const balance = (code) => String(net.get(String(accounts.find((a) => a.code === code)?._id)) || 0n);
      const lines = accounts
        .filter((a) => ["REVENUE", "EXPENSE"].includes(a.type))
        .map((a) => ({
          code: a.code,
          name: a.name,
          type: a.type,
          amount: String((period.get(String(a._id)) || 0n) * (a.type === "REVENUE" ? -1n : 1n)),
        }));
      return {
        ...ctx,
        openingBalance: await openingBalance.status(Journal,ctx.id,session),
        cash: balance("1000"),
        bank: balance("1010"),
        lines,
        people: ctx.people.map((p) => ({ ...p, posted: String(-(byPerson.get(p.id) || 0n)) })),
      };
    });
    res.json({ success: true, ...result });
  }),
);
// Opening subledger preparation is intentionally read-only until the operational
// cutover and invoice/registration controls are implemented.
const openingReview=require("../services/openingSubledgerReview");
router.get("/opening-readiness",wrap(async(req,res)=>{
 if(Object.keys(req.query).length)fail("Opening readiness does not accept query filters.");
 const result=await mongoose.connection.transaction(async session=>{
  const ctx=await context(req.user.userId,session);
  const data=await openingReview.read(mongoose.connection,ctx.id,session);
  return {success:true,companyId:String(ctx.id),reviewOnly:true,openingState:await openingBalance.status(Journal,ctx.id,session),...data};
 },{readConcern:{level:"snapshot"}});
 res.json(result);
}));
router.post("/opening-readiness/preview",wrap(async(req,res)=>{
 const result=await mongoose.connection.transaction(async session=>{
  const ctx=await context(req.user.userId,session);
  if(!ctx.active)reject(409,"Company inactive.");
  const state=await openingBalance.status(Journal,ctx.id,session);
  if(state.status!=="AVAILABLE")reject(409,"Opening balance window is not available.");
  const data=await openingReview.read(mongoose.connection,ctx.id,session);
  return openingReview.review(req.body,data.snapshot,ctx.id);
 },{readConcern:{level:"snapshot"}});
 res.json(result);
}));

const periodRules=require("../services/financePeriod");
const procurement=require("../services/procurement");
const supplierPayment=require("../services/supplierPayment");
const purchaseReturn=require("../services/purchaseReturn");
router.get("/procurement/:kind",wrap(async(req,res)=>{
 const result=await mongoose.connection.transaction(async session=>{
  const ctx=await context(req.user.userId,session);
  return {success:true,companyId:String(ctx.id),...await (req.params.kind==="return-items"?purchaseReturn.items(mongoose.connection.db,ctx.id,req.query,session):(["payables","payments","returns"].includes(req.params.kind)?supplierPayment:procurement).list(mongoose.connection.db,ctx.id,req.params.kind,req.query,session))};
 },{readConcern:{level:"snapshot"}});
 res.json(result);
}));
for(const kind of ["suppliers","drafts"]){
 router.post("/procurement/"+kind,wrap(async(req,res)=>{
  if(Object.keys(req.query).length)fail("Unexpected procurement filters.");
  // Ensure models/collections are ready before entering a transaction.
  if(kind==="suppliers")await require("../../../models/Supplier").init();
  else await require("../../../models/Purchase").init();
  const result=await mongoose.connection.transaction(async session=>{
   const ctx=await context(req.user.userId,session);
   if(!ctx.active)reject(409,"Company inactive.");
   await lockCompanyFinance(ctx.id,session);
   const recordAudit=async(target,event)=>audit(req,target,event,session);
   const data=kind==="suppliers"?
    await procurement.saveSupplier(ctx.id,req.user.userId,req.body,session,recordAudit):
    await procurement.saveDraft(mongoose.connection.db,ctx.id,req.user.userId,req.body,session,recordAudit);
   return {success:true,companyId:String(ctx.id),...data};
  });
  res.status(result.reused?200:201).json(result);
 }));
}
const goodsReceipt=require("../services/goodsReceipt");
router.post("/procurement/receipts",wrap(async(req,res)=>{
 if(Object.keys(req.query).length)fail("Unexpected receipt filters.");
 await Promise.all([require("../models/GoodsReceipt").init(),require("../../inventory/models/StockMovement").init()]);
 const result=await mongoose.connection.transaction(async session=>{
  const ctx=await context(req.user.userId,session);
  if(!ctx.active)reject(409,"Company inactive.");
  await lockCompanyFinance(ctx.id,session);
  const data=await goodsReceipt.saveReceipt(mongoose.connection.db,ctx.id,req.user.userId,req.body,session,
    (target,event)=>audit(req,target,event,session),
    async now=>periodRules.assertOpen(await periodState(ctx.id,session),now));
  return {success:true,companyId:String(ctx.id),...data};
 });
 res.status(result.reused?200:201).json(result);
}));
const purchaseInvoice=require("../services/purchaseInvoice");
router.post("/procurement/invoices",express.raw({type:"application/octet-stream",limit:generalJournal.MAX_PDF+generalJournal.MAX_HEADER+1,inflate:false}),wrap(async(req,res)=>{
 if(Object.keys(req.query).length)fail("Unexpected invoice filters.");
 if(!purchaseInvoice.enabled())reject(409,"Purchase invoice posting is restricted to local testing.");
 const now=new Date(),input=purchaseInvoice.parse(req.body,now);
 await Promise.all([require("../models/PurchaseInvoice").init(),require("../models/InventoryCostPosition").init()]);
 const result=await mongoose.connection.transaction(async session=>{
  const ctx=await context(req.user.userId,session);
  if(!ctx.active)reject(409,"Company inactive.");
  const posting=await beginPosting({companyId:ctx.id,actorId:req.user.userId,session,auditRequest:req});
  return {success:true,companyId:String(ctx.id),...await purchaseInvoice.save(mongoose.connection.db,ctx.id,req.user.userId,input,session,posting,now)};
 });
 res.status(result.reused?200:201).json(result);
}));
router.post("/procurement/payments",express.raw({type:"application/octet-stream",limit:generalJournal.MAX_PDF+generalJournal.MAX_HEADER+1,inflate:false}),wrap(async(req,res)=>{
 if(Object.keys(req.query).length)fail("Unexpected payment filters.");
 if(!supplierPayment.enabled())reject(409,"Supplier payment posting is restricted to local testing.");
 const now=new Date(),input=supplierPayment.parse(req.body);
 await require("../models/SupplierPayment").init();
 const result=await mongoose.connection.transaction(async session=>{
  const ctx=await context(req.user.userId,session);
  if(!ctx.active)reject(409,"Company inactive.");
  const posting=await beginPosting({companyId:ctx.id,actorId:req.user.userId,session,auditRequest:req});
  return {success:true,companyId:String(ctx.id),...await supplierPayment.save(mongoose.connection.db,ctx.id,req.user.userId,input,session,posting,now)};
 });
 res.status(result.reused?200:201).json(result);
}));
router.post("/procurement/returns",express.raw({type:"application/octet-stream",limit:generalJournal.MAX_PDF+generalJournal.MAX_HEADER+1,inflate:false}),wrap(async(req,res)=>{
 if(Object.keys(req.query).length)fail("Unexpected return filters.");
 if(!purchaseReturn.enabled())reject(409,"Purchase return posting is restricted to local testing.");
 const now=new Date(),input=purchaseReturn.parse(req.body);
 await Promise.all([require("../models/PurchaseReturn").init(),require("../../inventory/models/StockMovement").init()]);
 const result=await mongoose.connection.transaction(async session=>{
  const ctx=await context(req.user.userId,session);
  if(!ctx.active)reject(409,"Company inactive.");
  const posting=await beginPosting({companyId:ctx.id,actorId:req.user.userId,session,auditRequest:req});
  return {success:true,companyId:String(ctx.id),...await purchaseReturn.save(mongoose.connection.db,ctx.id,req.user.userId,input,session,posting,now)};
 });
 res.status(result.reused?200:201).json(result);
}));
const procurementReconciliation=require("../services/procurementReconciliation");
router.get("/procurement-reconciliation",wrap(async(req,res)=>{
 const page=procurementReconciliation.valuationPage(req.query);
 const result=await mongoose.connection.transaction(async session=>{
  const ctx=await context(req.user.userId,session);
  return {success:true,companyId:String(ctx.id),...await procurementReconciliation.read(mongoose.connection.db,ctx.id,session,page)};
 },{readConcern:{level:"snapshot"}});
 res.json(result);
}));
const yearEndReview=require("../services/yearEndReview");
router.get("/year-end-review",wrap(async(req,res)=>{
 const window=yearEndReview.reportingWindow(req.query,new Date());
 const result=await mongoose.connection.transaction(async session=>{
  const ctx=await context(req.user.userId,session);
  return {success:true,companyId:String(ctx.id),...await yearEndReview.read(ctx.id,window,await periodState(ctx.id,session),session)};
 },{readConcern:{level:"snapshot"}});
 res.json(result);
}));
router.get("/period-control",wrap(async(req,res)=>{
 if(Object.keys(req.query).length)fail("No period filters accepted.");
 const result=await mongoose.connection.transaction(async session=>{
  const ctx=await context(req.user.userId,session);
  const prefix=String(ctx.id)+":";
  const events=await db("financeperiodhistory").find({_id:{$gte:prefix,$lt:prefix+"~"},companyId:ctx.id},{session,projection:{_id:0,version:1,event:1,previousLockedThrough:1,lockedThrough:1,reason:1,actorId:1,createdAt:1}}).sort({_id:-1}).limit(101).toArray();
  return {success:true,companyId:String(ctx.id),period:periodRules.state(await periodState(ctx.id,session)),todayIST:periodRules.istDay(new Date()),events:events.slice(0,100),hasMore:events.length>100};
 },{readConcern:{level:"snapshot"}});
 res.json(result);
}));
router.post("/period-control",wrap(async(req,res)=>{
 if(Object.keys(req.query).length)fail("No period filters accepted.");
 await assertIndexes();
 const result=await mongoose.connection.transaction(async session=>{
  const ctx=await context(req.user.userId,session);
  if(!ctx.active||String(ctx.id)!==req.body?.companyId)reject(409,"Check active company and reload.");
  await lockCompanyFinance(ctx.id,session);
  const now=new Date();
  const changed=periodRules.change(await periodState(ctx.id,session),req.body,ctx.id,now);
  const {next,previous,event,reason}=changed;
  await db("companyfinancelocks").updateOne({_id:ctx.id},{$set:{periodControl:next}},{session});
  await db("financeperiodhistory").insertOne({_id:String(ctx.id)+":"+String(next.version).padStart(16,"0"),companyId:ctx.id,version:next.version,event,previousLockedThrough:previous.lockedThrough,lockedThrough:next.lockedThrough,reason,actorId:new mongoose.Types.ObjectId(req.user.userId),createdAt:now},{session});
  await audit(req,ctx.id,event==="PERIOD_LOCKED"?"COMPANY_PERIOD_LOCKED":"COMPANY_PERIOD_REOPENED",session);
  return {success:true,companyId:String(ctx.id),period:next};
 });
 res.json(result);
}));

// Company-specific custom ledgers never change or replace standard accounts.
router.post("/ledgers", wrap(async (req, res) => {
  let details;
  try { details = ledgerRules.validateLedger(req.body); }
  catch (error) { fail(error.message); }
  await assertIndexes();
  const result = await mongoose.connection.transaction(async (session) => {
    const ctx = await context(req.user.userId, session);
    if (!ctx.active || String(ctx.id) !== req.body.companyId) reject(409, "Check active company and reload.");
    await lockCompanyFinance(ctx.id, session);
    const accounts = await Account.find(ledgerRules.scope(ctx.id)).session(session).lean();
    if (!chart.every(([code,,type]) => accounts.some(a=>a.code===code && a.type===type && a.companyId===undefined)))
      reject(409, "Initialize the chart of accounts first.");
    if (accounts.some(a=>a.name.normalize("NFKC").trim().replace(/ +/g," ").toLowerCase()===details.nameKey))
      reject(409, "Ledger name already exists. Refresh the chart of accounts.");
    if (accounts.filter(a=>String(a.companyId)===String(ctx.id)).length>=200)
      reject(409, "Custom ledger limit reached.");
    const code = String(require("node:crypto").randomInt(90000000,100000000));
    const [row] = await Account.create([{
      ...details, code, companyId:ctx.id, isActive:true,
      createdBy:req.user.userId
    }], { session });
    await db("financeledgerhistory").insertOne({
      companyId:ctx.id, ledgerId:row._id, event:"LEDGER_CREATED",
      actorId:new mongoose.Types.ObjectId(req.user.userId), code, name:details.name,
      type:details.type, group:details.group, createdAt:new Date()
    }, {session});
    return {success:true,account:{_id:row._id,code:row.code,name:row.name,type:row.type,group:row.group,isActive:true,statusVersion:row.statusVersion,companyId:ctx.id}};
  });
  res.status(201).json(result);
}));

// Status only: a used ledger is never retired; standard accounts are not editable.
// Use the same transactional company lock as posting, preventing a post/retire race.
router.post("/ledgers/status", wrap(async (req, res) => {
  let input;
  try { input = ledgerRules.validateStatus(req.body); }
  catch (e) { fail(e.message); }
  await assertIndexes();
  const result = await mongoose.connection.transaction(async session => {
    const ctx = await context(req.user.userId, session);
    if (!ctx.active || String(ctx.id) !== input.companyId) reject(409,"Check active company and reload.");
    await lockCompanyFinance(ctx.id, session);
    const row = await Account.findOne({_id:input.ledgerId,companyId:ctx.id}).session(session);
    if (!row || !/^9[0-9]{7}$/.test(row.code) ||
        !ledgerRules.groups[row.type]?.includes(row.group)) reject(404,"Custom company ledger unavailable.");
    const version = row.statusVersion ?? 0;
    if (version !== input.expectedVersion) reject(409,"Ledger changed. Refresh the chart of accounts before retrying.");
    if (row.isActive === input.isActive) reject(409,"Ledger already has this status. Refresh accounts.");
    if (!input.isActive && await Journal.exists({"lines.accountId":row._id}).session(session).maxTimeMS(10000))
      reject(409,"This ledger has posted history and cannot be deactivated.");
    const previous = row.isActive;
    row.isActive = input.isActive;
    row.statusVersion = version + 1;
    await row.save({session});
    await db("financeledgerhistory").insertOne({
      companyId:ctx.id, ledgerId:row._id, event:input.isActive?"LEDGER_ACTIVATED":"LEDGER_DEACTIVATED",
      actorId:new mongoose.Types.ObjectId(req.user.userId), code:row.code, name:row.name,
      type:row.type, group:row.group, previousActive:previous, isActive:row.isActive,
      statusVersion:row.statusVersion, reason:input.reason, createdAt:new Date()
    },{session});
    return {success:true,account:{_id:row._id,companyId:ctx.id,code:row.code,name:row.name,type:row.type,
      group:row.group,isActive:row.isActive,statusVersion:row.statusVersion}};
  });
  res.json(result);
}));

// Read-only history; no filename, proof, key or other company records are returned.
router.get("/ledgers/:id/history", wrap(async (req,res) => {
  if (!isId(req.params.id) || Object.keys(req.query).length) fail("Invalid ledger history request.");
  const result=await mongoose.connection.transaction(async session=>{
    const ctx=await context(req.user.userId,session);
    const row=await Account.findOne({_id:req.params.id,companyId:ctx.id}).session(session).select("_id code name").lean();
    if(!row) reject(404,"Custom company ledger unavailable.");
    const events=await db("financeledgerhistory").find({companyId:ctx.id,ledgerId:row._id},{session,
      projection:{_id:0,event:1,actorId:1,createdAt:1,reason:1,isActive:1,previousActive:1,statusVersion:1}})
      .sort({createdAt:-1,_id:-1}).limit(101).toArray();
    return {success:true,companyId:ctx.id,ledgerId:row._id,events:events.slice(0,100),hasMore:events.length>100};
  });
  res.json(result);
}));

async function recovery(req, cancel) {
  exact(req.body, ["companyId", "requestKey"]);
  if (!isId(req.body.companyId) || !validateRequestKey(req.body.requestKey)) {
    fail("Invalid recovery request.");
  }

  const requestKey = req.body.requestKey.toLowerCase();
  if (cancel) await assertIndexes();

  return mongoose.connection.transaction(async (session) => {
    const ctx = await context(req.user.userId, session);
    if (String(ctx.id) !== req.body.companyId) {
      reject(409, "Check company and reload.");
    }

    // Cancellation is safe even for a suspended company; it never posts money.
    // Acquiring the same lock as post() makes a cancellation and a late
    // posting mutually exclusive, including transaction retries.
    if (cancel) await lockCompanyFinance(ctx.id, session);

    const existing = await Journal.findOne({ companyId: ctx.id, requestKey })
      .select("_id reference voucherNumber voucherType financialYear")
      .session(session)
      .lean();

    if (existing) {
      return {
        success: true,
        recoveryStatus: "POSTED",
        id: existing._id,
        reference: existing.reference,
        voucherNumber: existing.voucherNumber,
        voucherType: existing.voucherType,
        financialYear: existing.financialYear
      };
    }

    const key = cancellationId(ctx.id, requestKey);
    const fences = db("financecancelledrequests");
    const prior = await fences.findOne({ _id: key }, { session });
    if (prior) return { success: true, recoveryStatus: "CANCELLED" };

    // Read-only lookup. Absence is NOT proof of failure: a request may
    // still be in flight. Only a committed cancellation fence is final.
    if (!cancel) return { success: true, recoveryStatus: "UNKNOWN" };

    await fences.insertOne({
      _id: key,
      companyId: ctx.id,
      requestKey,
      cancelledBy: new mongoose.Types.ObjectId(req.user.userId),
      cancelledAt: new Date()
    }, { session });
    return { success: true, recoveryStatus: "CANCELLED" };
  });
}

router.post("/recovery/status", wrap(async (req, res) => {
  res.json(await recovery(req, false));
}));

router.post("/recovery/cancel", wrap(async (req, res) => {
  res.json(await recovery(req, true));
}));

async function post(req, input, reverse, preview = false) {
  return mongoose.connection.transaction(async (session) => {
    const ctx = await context(req.user.userId, session);
    if (!ctx.active || String(ctx.id) !== input.companyId) reject(409, "Check active company and reload.");
    const posting=await beginPosting({companyId:ctx.id,actorId:req.user.userId,session,preview,auditRequest:req});
    if(!reverse){
      const replay=await posting.lookupRequest(input);
      if(replay)return replay;
    }
    const postingDate=new Date();
    await posting.checkPeriod(postingDate);
    const accounts=await posting.readAccounts();
    function account(code, expectedType) {
      const a = accounts.find((x) => x.code === code);
      if (!ledgerRules.permittedAccount(a,ctx.id,chart,expectedType))
        reject(409, "Inactive or unavailable account.");
      return a._id;
    }
    let data;
    if (reverse) {
      const original = await Journal.findOne({ _id: input.id, companyId: ctx.id, source: { $in: [...types,generalJournal.SOURCE,openingBalance.SOURCE] } })
        .session(session)
        .lean();
      if (!original) reject(404, "Original company entry unavailable.");
      if (await Journal.exists({ reversalOf: original._id }).session(session))
        reject(409, "Entry already reversed.");
      if(original.source===openingBalance.SOURCE){
        const state=await openingBalance.status(Journal,ctx.id,session);
        if(state.status!=="POSTED"||state.journalId!==String(original._id))reject(409,"Opening balance correction is locked after ordinary activity.");
      }
      if(original.source===generalJournal.SOURCE && original.lines.some(l=>!generalJournal.permittedAccount(accounts.find(a=>String(a._id)===String(l.accountId)),ctx.id,chart)))
        reject(409,"General journal contains unavailable or protected accounts.");
      data = {
        source: "REVERSAL",
        reversalOf: original._id,
        reference: "REV-" + input.id,
        description: input.reason,
        contributorId: original.contributorId,
        ...(original.capitalAllocations?.length?{capitalAccountId:original.capitalAccountId,capitalAllocations:original.capitalAllocations}:{}),
        lines: original.lines.map((l) => ({
          accountId: l.accountId,
          debitPaise: l.creditPaise,
          creditPaise: l.debitPaise,
        })),
      };
    } else if(input.source===openingBalance.SOURCE){
      const state=await openingBalance.status(Journal,ctx.id,session);
      if(state.status!=="AVAILABLE")reject(409,"Opening balance is already posted or company books contain other activity.");
      if(input.contributorId&&!ctx.people.some(p=>p.id===input.contributorId)||input.capitalAllocations?.some(a=>!ctx.people.some(p=>p.id===a.contributorId)))reject(409,"Unknown registered contributor.");
      data={reference:input.reference,requestKey:input.requestKey,requestFingerprint:input.requestFingerprint,
        externalReference:input.externalReference,description:input.description,source:openingBalance.SOURCE,
        hasProof:true,contributorId:input.contributorId||undefined,
        ...(input.capitalAllocations?.length?{capitalAccountId:account("3000"),capitalAllocations:input.capitalAllocations}:{}),lines:input.lines.map(line=>{
          const a=accounts.find(row=>row.code===line.code);
          if(!openingBalance.permittedLine(a,line,ctx.id,chart))reject(409,"Unavailable or protected opening account, or incorrect balance side.");
          return {accountId:a._id,debitPaise:line.debitPaise,creditPaise:line.creditPaise};
        })};
    } else if(input.source===generalJournal.SOURCE){
      data={reference:input.reference,requestKey:input.requestKey,requestFingerprint:input.requestFingerprint,
        externalReference:input.externalReference,description:input.description,source:generalJournal.SOURCE,
        hasProof:!!input.pdf.length,lines:input.lines.map(line=>{
          const a=accounts.find(row=>row.code===line.code);
          if(!generalJournal.permittedAccount(a,ctx.id,chart))reject(409,"Inactive, unavailable or protected journal account.");
          return {accountId:a._id,debitPaise:line.debitPaise,creditPaise:line.creditPaise};
        })};
    } else {
      if (input.person && !ctx.people.some((p) => p.id === input.person)) fail("Unknown contributor.");
      data = {
        reference: input.reference,

        ...(input.requestKey ? {
          requestKey: input.requestKey,
          requestFingerprint: input.requestFingerprint,
          externalReference: input.externalReference
        } : {}),
        description: input.description,
        source: input.source,
        hasProof: !!input.pdf.length,
        contributorId: input.person || undefined,
        lines: [
          { accountId: account(input.debit,input.source==="EXPENSE"?"EXPENSE":undefined), debitPaise: input.paise, creditPaise: 0 },
          { accountId: account(input.credit,input.source==="MANUAL_INCOME"?"REVENUE":undefined), debitPaise: 0, creditPaise: input.paise },
        ],
      };
    }
    if(preview)await posting.checkLines(data);
    if(data.capitalAllocations?.length&&reverse){
      const capitalByPerson=await capital(session,ctx.id,account("3000"));
      for(const a of data.capitalAllocations)if(-(capitalByPerson.get(String(a.contributorId))||0n)<BigInt(a.paise))reject(409,"Amount exceeds a contributor's net posted capital.");
    }
    if (data.contributorId) {
      const equity = account("3000");
      const debit = data.lines.find((l) => String(l.accountId) === String(equity))?.debitPaise;
      if (debit) {
        const capitalByPerson = await capital(session, ctx.id, equity);
        if (-(capitalByPerson.get(String(data.contributorId)) || 0n) < BigInt(debit))
          reject(409, "Amount exceeds this person's net posted capital.");
      }
    }
    if (preview) {
      if (await Journal.exists({
        reference: data.reference
      }).session(session)) {
        reject(409, "Duplicate transaction reference.");
      }

      const net = await totals(session, {
        companyId: ctx.id
      });

      const lines = data.lines.map(line => {
        const a = accounts.find(
          item => String(item._id) === String(line.accountId)
        );

        const before = net.get(String(line.accountId)) || 0n;

        const change =
          BigInt(line.debitPaise) -
          BigInt(line.creditPaise);

        return {
          code: a.code,
          name: a.name,
          type: a.type,
          debitPaise: String(line.debitPaise),
          creditPaise: String(line.creditPaise),
          beforePaise: String(before),
          afterPaise: String(before + change)
        };
      });

      const debit = lines.reduce(
        (n, l) => n + BigInt(l.debitPaise), 0n
      );

      const credit = lines.reduce(
        (n, l) => n + BigInt(l.creditPaise), 0n
      );

      if (debit !== credit || debit <= 0n) {
        reject(409, "Invalid journal balance.");
      }

      const profit = lines
        .filter(l => ["REVENUE", "EXPENSE"].includes(l.type))
        .reduce(
          (n, l) => n + BigInt(l.creditPaise) -
            BigInt(l.debitPaise),
          0n
        );

      return {
        success: true,
        preview: true,
        reference: input.requestKey
          ? null
          : data.reference,
        lines,
        totalDebitPaise: String(debit),
        totalCreditPaise: String(credit),
        differencePaise: String(debit - credit),
        profitImpactPaise: String(profit),
        ...(input.capitalAllocations?{capitalAllocations:input.capitalAllocations.map(a=>({...a,paise:String(a.paise)}))}:{}),
        balanced: true
      };
    }

    if (!reverse && input.requestKey) {
      data.reference = generateReference(
        ctx.id,
        postingDate
      );
    }

    return posting.commit(data,postingDate,{pdf:input.pdf});
  });
}
router.post(
  "/",
  express.raw({ type: "application/octet-stream", limit: max + 4097, inflate: false }),
  wrap(async (req, res) => {
    const result = await post(
      req,
      parse(req.body),
      false
    );

    res.status(result.replayed ? 200 : 201)
      .json(result);
  }),
);
router.post(
  "/preview",
  express.raw({
    type: "application/octet-stream",
    limit: max + 4097,
    inflate: false
  }),
  wrap(async (req, res) => {
    res.json(await post(req, parse(req.body), false, true));
  }),
);

// Same posting engine, request-key fence, company lock, audit and proof store.
for(const [endpoint,preview] of [["/general-journal/preview",true],["/general-journal",false]]){
  router.post(endpoint,express.raw({type:"application/octet-stream",limit:generalJournal.MAX_PDF+generalJournal.MAX_HEADER+1,inflate:false}),wrap(async(req,res)=>{
    const result=await post(req,generalJournal.parse(req.body),false,preview);
    res.status(preview||result.replayed?200:201).json(result);
  }));
}

for(const [endpoint,preview] of [["/opening-balance/preview",true],["/opening-balance",false]]){
  router.post(endpoint,express.raw({type:"application/octet-stream",limit:generalJournal.MAX_PDF+generalJournal.MAX_HEADER+1,inflate:false}),wrap(async(req,res)=>{
    const result=await post(req,openingBalance.parse(req.body),false,preview);
    res.status(preview||result.replayed?200:201).json(result);
  }));
}

router.post(
  "/reverse",
  wrap(async (req, res) => {
    exact(req.body, ["id", "companyId", "reason"]);
    if (!isId(req.body.id) || !isId(req.body.companyId)) fail("Invalid reference.");
    res.status(201).json(await post(req, { ...req.body, reason: description(req.body.reason) }, true));
  }),
);
router.get(
  "/:id/proof",
  wrap(async (req, res) => {
    if (!isId(req.params.id)) fail("Invalid entry.");
    const ctx = await context(req.user.userId, null);
    const row = await db("financeproofs").findOne({
      _id: new mongoose.Types.ObjectId(req.params.id),
      companyId: ctx.id,
    });
    if (!row) reject(404, "No proof found.");
    const pdf = open(row, "pdf");
    if (!(await audit(req, row._id, "COMPANY_PROOF_DOWNLOADED"))) reject(503, "Audit unavailable.");
    res.set({
      "Content-Disposition": 'attachment; filename="proof.pdf"',
      "Content-Security-Policy": "sandbox",
    });
    res.type("application/octet-stream").send(pdf);
  }),
);
router.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const status =
    err.clientStatus || (err.code === 11000 ? 409 : err.type === "entity.too.large" ? 413 : 503);
  res
    .status(status)
    .json({
      success: false,
      message: err.clientStatus
        ? err.message
        : status === 409
          ? "Conflict or duplicate reference. Refresh and check the journal."
          : status === 413
            ? "Maximum PDF size is 5 MB."
            : "Could not confirm this request. Refresh and check the journal before retrying.",
    });
});
module.exports = router;
