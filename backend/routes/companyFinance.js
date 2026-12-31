const express = require("express");
const mongoose = require("mongoose");
const Journal = require("../models/FinanceJournal");

const {
  generateReference,
  validateRequestKey,
  requestFingerprint
} = require("../services/financeReference");
const Account = require("../models/FinanceAccount");
const ledgerRules = require("../services/financeLedgers");
const chart = require("../config/chartOfAccounts");
const { assertOwner, assertIndexes } = require("../services/financeJournal");
const { recordSecurityEvent } = require("../utils/securityAuditService");
const vault = require("../utils/companyVault");
const { seal, open, reject } = vault("finance");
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
async function totals(session, match = {}, group = "$lines.accountId") {
  const rows = await Journal.aggregate([
    { $match: match },
    { $unwind: "$lines" },
    {
      $group: {
        _id: group,
        net: {
          $sum: { $subtract: [{ $toDecimal: "$lines.debitPaise" }, { $toDecimal: "$lines.creditPaise" }] },
        },
      },
    },
  ]).session(session);
  return new Map(rows.map((r) => [String(r._id), BigInt(r.net.toString())]));
}
async function capital(session, id, accountId) {
  return totals(
    session,
    { companyId: id, contributorId: { $exists: true } },
    { $cond: [{ $eq: ["$lines.accountId", accountId] }, "$contributorId", null] },
  );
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
        cash: balance("1000"),
        bank: balance("1010"),
        lines,
        people: ctx.people.map((p) => ({ ...p, posted: String(-(byPerson.get(p.id) || 0n)) })),
      };
    });
    res.json({ success: true, ...result });
  }),
);
// A permanent cancellation fence is scoped to the registered company.
// It shares the same transactional write lock as journal posting.
const cancellationId = (companyId, key) => String(companyId) + ":" + key;

async function lockCompanyFinance(companyId, session) {
  await db("companyfinancelocks").updateOne(
    { _id: companyId },
    { $inc: { revision: 1 } },
    { session, upsert: true },
  );
}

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
    return {success:true,account:{_id:row._id,code:row.code,name:row.name,type:row.type,group:row.group,isActive:true,companyId:ctx.id}};
  });
  res.status(201).json(result);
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
  await assertIndexes();
  return mongoose.connection.transaction(async (session) => {
    const ctx = await context(req.user.userId, session);
    if (!ctx.active || String(ctx.id) !== input.companyId) reject(409, "Check active company and reload.");
    // A shared write serializes balance checks across concurrent cash movements.
    if (!preview) await lockCompanyFinance(ctx.id, session);
    if (!reverse && input.requestKey) {
      if (await db("financecancelledrequests").findOne(
        { _id: cancellationId(ctx.id, input.requestKey) },
        { session, projection: { _id: 1 } }
      )) {
        reject(409, "This transaction request was cancelled and cannot be posted.");
      }

      const existing = await Journal.findOne({
        companyId: ctx.id,
        requestKey: input.requestKey
      })
        .select("+requestFingerprint")
        .session(session)
        .lean();

      if (existing) {
        if (
          existing.requestFingerprint !==
          input.requestFingerprint
        ) {
          reject(
            409,
            "Request key already used with different transaction details."
          );
        }

        if (preview) {
          reject(409, "This transaction is already posted.");
        }

        return {
          success: true,
          replayed: true,
          id: existing._id,
          reference: existing.reference,
          voucherNumber: existing.voucherNumber,
          voucherType: existing.voucherType,
          financialYear: existing.financialYear
        };
      }
    }

    const accounts = await Account.find(ledgerRules.scope(ctx.id)).session(session).lean();
    function account(code, expectedType) {
      const a = accounts.find((x) => x.code === code);
      if (!ledgerRules.permittedAccount(a,ctx.id,chart,expectedType))
        reject(409, "Inactive or unavailable account.");
      return a._id;
    }
    let data;
    if (reverse) {
      const original = await Journal.findOne({ _id: input.id, companyId: ctx.id, source: { $in: types } })
        .session(session)
        .lean();
      if (!original) reject(404, "Original company entry unavailable.");
      if (await Journal.exists({ reversalOf: original._id }).session(session))
        reject(409, "Entry already reversed.");
      data = {
        source: "REVERSAL",
        reversalOf: original._id,
        reference: "REV-" + input.id,
        description: input.reason,
        contributorId: original.contributorId,
        lines: original.lines.map((l) => ({
          accountId: l.accountId,
          debitPaise: l.creditPaise,
          creditPaise: l.debitPaise,
        })),
      };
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
    if(data.lines.some(l=>!accounts.some(a=>String(a._id)===String(l.accountId)))) reject(409,"Company ledger account unavailable.");
    const outgoing = data.lines.find((l) => l.creditPaise > 0);
    if (liquid.some((code) => String(account(code)) === String(outgoing.accountId))) {
      const net = await totals(session, { companyId: ctx.id });
      if ((net.get(String(outgoing.accountId)) || 0n) < BigInt(outgoing.creditPaise))
        reject(409, "Insufficient posted funds in this account.");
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
        balanced: true
      };
    }

    const postingDate = new Date();

    if (!reverse && input.requestKey) {
      data.reference = generateReference(
        ctx.id,
        postingDate
      );
    }

    const { allocateVoucher } =
      require("../services/financeVoucher");

    const voucher = await allocateVoucher({
      companyId: ctx.id,
      source: data.source,
      postingDate,
      session
    });

    const [row] = await Journal.create(
      [{
        ...data,
        ...voucher,
        companyId: ctx.id,
        postedBy: req.user.userId,
        postingDate
      }],
      { session },
    );
    if (input.pdf?.length) {
      await db("financeproofs").insertOne(
        { _id: row._id, companyId: ctx.id, pdf: seal(input.pdf, row._id, "pdf") },
        { session },
      );
    }
    await audit(req, row._id, reverse ? "COMPANY_ENTRY_REVERSED" : "COMPANY_ENTRY_POSTED", session);
    return {
      success: true,
      reference: row.reference,
      id: row._id,
      voucherNumber: row.voucherNumber,
      voucherType: row.voucherType,
      financialYear: row.financialYear
    };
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
