const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const express = require("express");
const crypto = require("node:crypto");
const User = require("../models/User");
const Audit = require("../models/SecurityAudit");
const Journal = require("../models/FinanceJournal");
const { initializeAccounts } = require("../services/financeJournal");
const router = require("../routes/companyFinance");
const vault = require("../utils/companyVault")("ownership");

test("Company money movements", async (t) => {
  const uri = process.env.COMMERCE_TEST_URI;
  assert.match(uri || "", /^mongodb:\/\/127\.0\.0\.1:\d+\/\?replicaSet=[a-zA-Z0-9_-]+$/);
  await mongoose.connect(uri, { dbName: "company_finance_" + new mongoose.Types.ObjectId() });
  t.after(() => mongoose.disconnect());
  const old = process.env.COMPANY_SETTINGS_KEY;
  t.after(() => {
    if (old === undefined) delete process.env.COMPANY_SETTINGS_KEY;
    else process.env.COMPANY_SETTINGS_KEY = old;
  });
  process.env.COMPANY_SETTINGS_KEY = crypto.randomBytes(32).toString("hex");
  const db = mongoose.connection.db;
  const id = () => new mongoose.Types.ObjectId();
  const actor = id(),
    org = id(),
    person = String(id()),
    companyId = String(org);
  await User.collection.insertOne({ _id: actor, role: "superadmin", isActive: true });
  await Audit.init();
  await initializeAccounts(actor);
  await db.collection("companysettings").insertOne({ _id: "platform-company", organizationId: org });
  await db
    .collection("organizations")
    .insertOne({ _id: org, businessName: "Test", isActive: true, approvalStatus: "APPROVED" });
  const register = vault.seal(
    JSON.stringify({ people: [{ name: "Founder", id: person, paise: 5000000 }] }),
    org,
    "register",
  );
  await db.collection("companyownership").insertOne({ _id: org, register });
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    req.user = { userId: String(actor), role: req.headers.role, portal: req.headers.portal };
    next();
  });
  app.use(router);
  const server = await new Promise((done) => {
    const instance = app.listen(0, "127.0.0.1", () => done(instance));
  });
  t.after(() => new Promise((done) => server.close(done)));
  const call = (path = "", body = null, role = "superadmin", portal = "super-admin") =>
    fetch("http://127.0.0.1:" + server.address().port + path, {
      method: body ? "POST" : "GET",
      body,
      headers: {
        role,
        portal,
        "Content-Type": path === "/reverse" || path === "/ledgers" || path.startsWith("/recovery/") ? "application/json" : "application/octet-stream",
      },
    });
  const doc = {
    companyId,
    source: "CAPITAL_IN",
    person,
    category: "",
    fund: "1010",
    amount: "30000.25",
    reference: "DEP-001",
    description: "First deposit",
  };
  const send = (fields = {}, pdf = "") => call("", JSON.stringify({ ...doc, ...fields }) + "\n" + pdf);
  const reverse = (id) =>
    call("/reverse", JSON.stringify({ id, companyId, reason: "Correct earlier entry" }));
  const report = async (path = "") => await (await call(path)).json();
  const expense = {
    source: "EXPENSE",
    person: "",
    amount: "1000.25",
    category: "5110",
    reference: "BILL-001",
  };
  await t.test("Register never credits bank, wrong roles and portal blocked", async () => {
    const data = await report();
    assert.equal(data.bank, "0");
    assert.equal(data.people[0].posted, "0");
    assert.equal((await call("", null, "admin")).status, 403);
    assert.equal((await call("", null, "superadmin", "operations")).status, 403);
    assert.equal((await send(expense)).status, 409);
  });
  await t.test("Invalid account, actor injection, negative and fractional paise rejected", async () => {
    for (const patch of [
      { person: String(id()) },
      { amount: "1.001" },
      { amount: "-10" },
      { amount: "0.00" },
      { fund: "1020" },
      { postedBy: String(id()) },
      { ...expense, category: "3000" },
    ])
      assert.equal((await send(patch)).status, 400);
    assert.equal((await send({}, "bad")).status, 400);
    assert.equal((await send({ companyId: String(id()) })).status, 409);
  });

  await t.test("Foreign company funds cannot affect company books", async () => {
    const Account = require("../models/FinanceAccount");

    const bank = await Account.findOne({ code: "1010" });
    const revenue = await Account.findOne({ code: "4020" });

    const foreignCompany = id();

    const foreign = await Journal.create({
      companyId: foreignCompany,
      reference: "FOREIGN-ISOLATION-001",
      source: "MANUAL_INCOME",
      description: "Foreign company isolation test",
      postingDate: new Date(),
      postedBy: actor,
      lines: [
        {
          accountId: bank._id,
          debitPaise: 10000000,
          creditPaise: 0
        },
        {
          accountId: revenue._id,
          debitPaise: 0,
          creditPaise: 10000000
        }
      ]
    });

    const data = await report();

    assert.equal(data.bank, "0");
    assert.equal(data.cash, "0");
    assert.equal(
      data.lines.find(l => l.code === "4020").amount,
      "0"
    );

    assert.equal(
      (await send({
        ...expense,
        reference: "ISOLATION-EXP-001"
      })).status,
      409
    );

    assert.equal(
      (await reverse(String(foreign._id))).status,
      404
    );
  });


  await t.test("Capital preview is balanced and read-only", async () => {
    const before = {
      journals: await Journal.countDocuments(),
      audits: await Audit.countDocuments(),
      proofs: await db.collection("financeproofs").countDocuments(),
      locks: await db.collection("companyfinancelocks").findOne({ _id: org })
    };

    const response = await call(
      "/preview",
      JSON.stringify(doc) + "\n%PDF-1.4\nsample test\n%%EOF"
    );

    assert.equal(response.status, 200);

    const data = await response.json();

    assert.equal(data.preview, true);
    assert.equal(data.balanced, true);
    assert.equal(data.totalDebitPaise, "3000025");
    assert.equal(data.totalCreditPaise, "3000025");
    assert.equal(data.differencePaise, "0");
    assert.equal(data.profitImpactPaise, "0");

    assert.equal(data.lines[0].code, "1010");
    assert.equal(data.lines[0].debitPaise, "3000025");
    assert.equal(data.lines[1].code, "3000");
    assert.equal(data.lines[1].creditPaise, "3000025");

    assert.equal(await Journal.countDocuments(), before.journals);
    assert.equal(await Audit.countDocuments(), before.audits);

    assert.equal(
      await db.collection("financeproofs").countDocuments(),
      before.proofs
    );

    assert.deepEqual(
      await db.collection("companyfinancelocks").findOne({ _id: org }),
      before.locks
    );

    assert.equal((await report()).bank, "0");
  });

  await t.test("Preview rejects invalid and unauthorized requests", async () => {
    const preview = (fields = {}, role = "superadmin") =>
      call(
        "/preview",
        JSON.stringify({ ...doc, ...fields }) + "\n",
        role
      );

    assert.equal((await preview({}, "admin")).status, 403);
    assert.equal((await preview({ companyId: String(id()) })).status, 409);
    assert.equal((await preview({ amount: "0" })).status, 400);
    assert.equal((await preview({ amount: "1.001" })).status, 400);
    assert.equal((await preview({ person: String(id()) })).status, 400);
    assert.equal((await preview(expense)).status, 409);
    assert.equal((await preview({ postedBy: String(id()) })).status, 400);
  });

  const counters = db.collection(
    "financevouchercounters"
  );

  const { financialYear } =
    require("../services/financeVoucher");

  const fy = financialYear(new Date());

  const counter = (type) =>
    counters.findOne({
      _id: companyId + ":" + fy + ":" + type
    });

  await t.test("Preview never consumes voucher sequence", async () => {
    const before = await counters.countDocuments();

    const response = await call(
      "/preview",
      JSON.stringify(doc) + "\n"
    );

    assert.equal(response.status, 200);
    assert.equal(
      await counters.countDocuments(),
      before
    );
  });

  const pdf = "%PDF-1.4\nsample test\n%%EOF";
  await t.test("Duplicate reference, private proof and exact posted capital", async () => {
    const result = await Promise.all([send({}, pdf), send({}, pdf)]);
    assert.deepEqual(result.map((r) => r.status).sort(), [201, 409]);
    const row = await result.find((r) => r.status === 201).json();
    assert.equal(
      row.voucherNumber,
      "REC/" + fy + "/000001"
    );

    assert.equal(row.voucherType, "REC");
    assert.equal(row.financialYear, fy);

    assert.equal(
      (await counter("REC")).sequence,
      1
    );

    const stored = await Journal.findById(row.id);

    assert.equal(
      stored.voucherNumber,
      row.voucherNumber
    );

    const path = "/" + row.id + "/proof";
    assert.equal((await call(path, null, "admin")).status, 403);
    assert.equal(await (await call(path)).text(), pdf);
    const data = await report();
    assert.equal(data.bank, "3000025");
    assert.equal(data.people[0].posted, "3000025");
    assert.equal(
      data.lines.every((l) => l.amount === "0"),
      true,
    );
    assert.equal((await send({ reference: "dep-001" })).status, 409);
  });
  await t.test("Transfer, expense, revenue and date range", async () => {
    assert.equal(
      (await send({ source: "FUNDS_TRANSFER", person: "", reference: "TX-001", amount: "5000" })).status,
      201,
    );
    assert.equal((await send(expense)).status, 201);
    assert.equal(
      (
        await send({
          source: "MANUAL_INCOME",
          person: "",
          reference: "SALE-001",
          category: "4020",
          amount: "4000",
        })
      ).status,
      201,
    );
    const data = await report();
    assert.equal(data.cash, "500000");
    assert.equal(data.bank, "2800000");
    assert.equal(data.lines.find((l) => l.code === "5110").amount, "100025");
    assert.equal(data.lines.find((l) => l.code === "4020").amount, "400000");
    assert.ok((await report("?from=2000-01-01&to=2000-01-01")).lines.every((l) => l.amount === "0"));
    assert.equal((await call("?from=2025-02-29&to=2026-01-01")).status, 400);
  });
  await t.test("Voucher types have independent sequences", async () => {
    assert.equal(
      (await counter("REC")).sequence,
      2
    );

    assert.equal(
      (await counter("PAY")).sequence,
      1
    );

    assert.equal(
      (await counter("CON")).sequence,
      1
    );

    const rows = await Journal.find({
      companyId: org,
      voucherNumber: { $exists: true }
    }).lean();

    assert.equal(rows.length, 4);

    assert.equal(
      new Set(rows.map(r => r.voucherNumber)).size,
      rows.length
    );
  });

  await t.test("Concurrent withdrawals cannot overdraw, reversal only once", async () => {
    const withdraw = (reference) =>
      send({ reference, source: "CAPITAL_OUT", fund: "1000", amount: "3000" });
    const results = await Promise.all([withdraw("OUT-001"), withdraw("OUT-002")]);
    assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
    const row = await results.find((r) => r.status === 201).json();
    assert.equal((await report()).cash, "200000");
    assert.equal((await reverse(row.id)).status, 201);
    assert.equal((await reverse(row.id)).status, 409);
    assert.equal((await report()).cash, "500000");
    assert.equal(
      (await reverse(String((await Journal.findOne({ source: "CAPITAL_IN" }))._id))).status,
      409,
    );
  });
  await t.test("Audit failure rolls back proof and journal", async (sub) => {
    sub.mock.method(Audit, "create", async () => {
      throw Error("audit unavailable");
    });
    const before = await Journal.countDocuments();
    const beforeCounter = await counter("PAY");

    assert.equal(
      (await send({
        ...expense,
        reference: "BILL-002"
      }, pdf)).status,
      503
    );

    assert.deepEqual(
      await counter("PAY"),
      beforeCounter
    );
    assert.equal(await Journal.countDocuments(), before);
    assert.equal(await db.collection("financeproofs").countDocuments(), 1);
  });

  await t.test("Concurrent successful receipts get unique consecutive vouchers", async () => {
    const before = (await counter("REC")).sequence;

    const results = await Promise.all([
      send({
        source: "MANUAL_INCOME",
        person: "",
        category: "4020",
        amount: "100",
        reference: "VOUCHER-CONCURRENT-001"
      }),
      send({
        source: "MANUAL_INCOME",
        person: "",
        category: "4020",
        amount: "100",
        reference: "VOUCHER-CONCURRENT-002"
      })
    ]);

    assert.deepEqual(
      results.map(r => r.status),
      [201, 201]
    );

    const rows = await Promise.all(
      results.map(r => r.json())
    );

    const expected = [before + 1, before + 2]
      .map(n => "REC/" + fy + "/" +
        String(n).padStart(6, "0"));

    assert.deepEqual(
      rows.map(r => r.voucherNumber).sort(),
      expected.sort()
    );

    assert.equal(
      (await counter("REC")).sequence,
      before + 2
    );
  });

  await t.test("Voucher counters are isolated by company", async () => {
    const { allocateVoucher } =
      require("../services/financeVoucher");

    const foreignCompany = id();
    const before = await counter("REC");

    const voucher =
      await mongoose.connection.transaction(
        async session => allocateVoucher({
          companyId: foreignCompany,
          source: "CAPITAL_IN",
          postingDate: new Date(),
          session
        })
      );

    assert.equal(
      voucher.voucherNumber,
      "REC/" + fy + "/000001"
    );

    assert.deepEqual(
      await counter("REC"),
      before
    );
  });


  await t.test("Automatic reference and safe retry", async () => {
    const { reference, ...base } = doc;

    const entry = {
      ...base,
      source: "MANUAL_INCOME",
      person: "",
      category: "4020",
      amount: "100",
      description: "Automatic reference security test",
      requestKey: crypto.randomUUID(),
      externalReference: "UTR-TEST-001"
    };

    const body = (changes = {}, proof = "") =>
      JSON.stringify({
        ...entry,
        ...changes
      }) + "\n" + proof;

    const before = {
      journals: await Journal.countDocuments(),
      audits: await Audit.countDocuments(),
      proofs: await db.collection("financeproofs")
        .countDocuments(),
      sequence: (await counter("REC"))?.sequence || 0,
      bank: BigInt((await report()).bank)
    };

    const preview = await call(
      "/preview",
      body({}, pdf)
    );

    assert.equal(preview.status, 200);

    const review = await preview.json();

    assert.equal(review.balanced, true);
    assert.equal(review.reference, null);

    assert.equal(
      await Journal.countDocuments(),
      before.journals
    );

    assert.equal(
      (await counter("REC"))?.sequence || 0,
      before.sequence
    );

    const responses = await Promise.all([
      call("", body({}, pdf)),
      call("", body({}, pdf))
    ]);

    assert.deepEqual(
      responses.map(r => r.status).sort(),
      [200, 201]
    );

    const results = await Promise.all(
      responses.map(r => r.json())
    );

    assert.equal(results[0].id, results[1].id);

    assert.equal(
      results[0].reference,
      results[1].reference
    );

    assert.equal(
      results[0].voucherNumber,
      results[1].voucherNumber
    );

    assert.match(
      results[0].reference,
      /^TXN-\d{4}-[A-F0-9]{32}$/
    );

    assert.equal(
      results.filter(r => r.replayed === true).length,
      1
    );

    const stored = await Journal.findById(
      results[0].id
    ).select("+requestFingerprint");

    assert.equal(
      stored.externalReference,
      "UTR-TEST-001"
    );

    assert.equal(
      stored.requestKey,
      entry.requestKey
    );

    assert.match(
      stored.requestFingerprint,
      /^[a-f0-9]{64}$/
    );

    assert.equal(
      await Journal.countDocuments(),
      before.journals + 1
    );

    assert.equal(
      await Audit.countDocuments(),
      before.audits + 1
    );

    assert.equal(
      await db.collection("financeproofs")
        .countDocuments(),
      before.proofs + 1
    );

    assert.equal(
      (await counter("REC")).sequence,
      before.sequence + 1
    );

    assert.equal(
      BigInt((await report()).bank),
      before.bank + 10000n
    );

    for (const changes of [
      { amount: "200" },
      { externalReference: "UTR-CHANGED" },
      { description: "Changed transaction details" }
    ]) {
      assert.equal(
        (await call("", body(changes, pdf))).status,
        409
      );
    }

    assert.equal(
      (await call("", body())).status,
      409
    );

    assert.equal(
      (await call("", body({
        requestKey: "invalid-key"
      }))).status,
      400
    );

    assert.equal(
      (await call("", body({
        externalReference: "X".repeat(101)
      }))).status,
      400
    );

    assert.equal(
      (await call("", body({}, pdf), "admin")).status,
      403
    );

    assert.equal(
      (await call("", body({
        companyId: String(id())
      }, pdf))).status,
      409
    );

    assert.equal(
      await Journal.countDocuments(),
      before.journals + 1
    );

    assert.equal(
      (await counter("REC")).sequence,
      before.sequence + 1
    );
  });

  const recover = (action, key, overrides = {}, role = "superadmin", portal = "super-admin") =>
    call("/recovery/" + action, JSON.stringify({ companyId, requestKey: key, ...overrides }), role, portal);

  const recoveryEntry = (key) => {
    const { reference, ...base } = doc;
    return JSON.stringify({
      ...base, source: "MANUAL_INCOME", person: "", category: "4020",
      amount: "1.25", description: "Recovery test receipt",
      requestKey: key, externalReference: ""
    }) + "\n";
  };

  async function recoveryCounts() {
    return {
      journals: await Journal.countDocuments(),
      audits: await Audit.countDocuments(),
      proofs: await db.collection("financeproofs").countDocuments(),
      sequence: (await counter("REC"))?.sequence || 0,
      bank: (await report()).bank
    };
  }

  await t.test("Recovery lookup is read-only and unknown is not failed", async () => {
    const key = crypto.randomUUID();
    const before = await recoveryCounts();
    const lockBefore = await db.collection("companyfinancelocks").findOne({ _id: org });
    const response = await recover("status", key);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { success: true, recoveryStatus: "UNKNOWN" });
    assert.deepEqual(await recoveryCounts(), before);
    assert.deepEqual(await db.collection("companyfinancelocks").findOne({ _id: org }), lockBefore);
    assert.equal(await db.collection("financecancelledrequests").countDocuments(), 0);
  });

  await t.test("Recovery validates key, company, role, portal and exact fields", async () => {
    const key = crypto.randomUUID();
    for (const action of ["status", "cancel"]) {
      assert.equal((await recover(action, "bad")).status, 400);
      assert.equal((await recover(action, key, { companyId: String(id()) })).status, 409);
      assert.equal((await recover(action, key, { actorId: String(id()) })).status, 400);
      assert.equal((await recover(action, key, {}, "admin")).status, 403);
      assert.equal((await recover(action, key, {}, "superadmin", "operations")).status, 403);
    }
    assert.equal(await db.collection("financecancelledrequests").countDocuments(), 0);
  });

  await t.test("Cancellation is durable, idempotent and blocks all late posts", async () => {
    const key = crypto.randomUUID();
    const before = await recoveryCounts();
    for (let i = 0; i < 2; i++) {
      const response = await recover("cancel", key);
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), { success: true, recoveryStatus: "CANCELLED" });
    }
    const fence = await db.collection("financecancelledrequests").findOne({ _id: companyId + ":" + key });
    assert.ok(fence);
    assert.equal(String(fence.cancelledBy), String(actor));
    assert.equal(String(fence.companyId), companyId);
    assert.equal((await (await recover("status", key)).json()).recoveryStatus, "CANCELLED");
    assert.equal((await call("", recoveryEntry(key))).status, 409);
    assert.equal((await call("", recoveryEntry(key.toUpperCase()))).status, 409);
    assert.equal((await call("/preview", recoveryEntry(key))).status, 409);
    assert.deepEqual(await recoveryCounts(), before);
  });

  await t.test("Recovered posted transaction returns the original voucher; cancellation never reverses it", async () => {
    const key = crypto.randomUUID();
    const response = await call("", recoveryEntry(key));
    assert.equal(response.status, 201);
    const original = await response.json();
    const before = await recoveryCounts();
    for (const action of ["status", "cancel"]) {
      const lookup = await recover(action, key);
      assert.equal(lookup.status, 200);
      const data = await lookup.json();
      assert.equal(data.recoveryStatus, "POSTED");
      assert.equal(data.id, original.id);
      assert.equal(data.reference, original.reference);
      assert.equal(data.voucherNumber, original.voucherNumber);
      assert.equal(data.requestKey, undefined);
      assert.equal(data.requestFingerprint, undefined);
    }
    assert.equal(await db.collection("financecancelledrequests").countDocuments({ _id: companyId + ":" + key }), 0);
    assert.deepEqual(await recoveryCounts(), before);
  });

  await t.test("Concurrent posting and cancellation resolve to one final outcome", async () => {
    const key = crypto.randomUUID();
    const before = await recoveryCounts();
    const [posting, cancellation] = await Promise.all([
      call("", recoveryEntry(key)),
      recover("cancel", key)
    ]);
    assert.equal(cancellation.status, 200);
    const result = await cancellation.json();
    const lookup = await (await recover("status", key)).json();
    assert.equal(lookup.recoveryStatus, result.recoveryStatus);
    if (result.recoveryStatus === "POSTED") {
      assert.equal(posting.status, 201);
      assert.equal((await posting.json()).id, result.id);
      const after = await recoveryCounts();
      assert.equal(after.journals, before.journals + 1);
      assert.equal(after.sequence, before.sequence + 1);
      assert.equal(BigInt(after.bank), BigInt(before.bank) + 125n);
    } else {
      assert.equal(result.recoveryStatus, "CANCELLED");
      assert.equal(posting.status, 409);
      assert.deepEqual(await recoveryCounts(), before);
    }
  });

  await t.test("Recovery fences are company scoped", async () => {
    const key = crypto.randomUUID(), foreign = id();
    await db.collection("financecancelledrequests").insertOne({
      _id: String(foreign) + ":" + key, companyId: foreign, requestKey: key,
      cancelledBy: actor, cancelledAt: new Date()
    });
    assert.equal((await (await recover("status", key)).json()).recoveryStatus, "UNKNOWN");
    assert.equal((await call("", recoveryEntry(key))).status, 201);
    assert.equal((await (await recover("status", key)).json()).recoveryStatus, "POSTED");
  });

  await t.test("Custom ledgers are scoped, audited, and usable for income and expenses", async () => {
    const Account=require("../models/FinanceAccount");
    const create=(body,role="superadmin",portal="super-admin")=>call("/ledgers",JSON.stringify(body),role,portal);
    const info={companyId,name:"Other Income",type:"REVENUE",group:"OTHER_INCOME"};
    const before=await Journal.countDocuments();
    assert.equal((await create(info,"admin")).status,403);
    assert.equal((await create({...info,companyId:String(id())})).status,409);
    assert.equal((await create({...info,group:"OPERATING_EXPENSE"})).status,400);
    const result=await create(info);assert.equal(result.status,201);
    const income=(await result.json()).account;
    assert.match(income.code,/^9[0-9]{7}$/);
    assert.equal(income.companyId,companyId);
    assert.equal(await Journal.countDocuments(),before);
    assert.equal(await db.collection("financeledgerhistory").countDocuments({ledgerId:new mongoose.Types.ObjectId(income._id),companyId:org}),1);
    assert.equal((await create({...info,name:" other  income "})).status,409);
    const costResult=await create({companyId,name:"Cleaning Supplies",type:"EXPENSE",group:"OPERATING_EXPENSE"});
    assert.equal(costResult.status,201);
    const cost=(await costResult.json()).account;
    const foreignCode=["99999999","99999998","99999997"].find(c=>c!==income.code&&c!==cost.code);
    const foreign=await Account.create({code:foreignCode,name:"Foreign Private Ledger",nameKey:"foreign private ledger",companyId:id(),type:"REVENUE",group:"OTHER_INCOME",createdBy:actor});
    const payload={source:"MANUAL_INCOME",person:"",amount:"10",category:income.code,reference:"CUSTOM-INCOME-001"};
    assert.equal((await send({...payload,category:foreign.code})).status,409);
    assert.equal((await send({...payload,category:cost.code})).status,409);
    assert.equal((await send(payload)).status,201);
    assert.equal((await send({...expense,category:cost.code,amount:"1",reference:"CUSTOM-COST-001"})).status,201);
    const data=await report();
    assert.equal(data.lines.find(l=>l.code===income.code).amount,"1000");
    assert.equal(data.lines.find(l=>l.code===cost.code).amount,"100");
    assert.equal(data.lines.some(l=>l.code===foreign.code),false);
  });

  await t.test("Capital cannot go below zero, suspended business blocked", async () => {
    assert.equal(
      (
        await send({
          source: "MANUAL_INCOME",
          category: "4000",
          person: "",
          amount: "50000",
          reference: "SALE-002",
        })
      ).status,
      201,
    );
    assert.equal(
      (await send({ source: "CAPITAL_OUT", amount: "31000", reference: "OUT-003" })).status,
      409,
    );
    await db.collection("organizations").updateOne({ _id: org }, { $set: { isActive: false } });
    assert.equal((await send({ ...expense, reference: "BILL-003" })).status, 409);
    const suspendedKey = crypto.randomUUID();
    assert.equal((await (await recover("status", suspendedKey)).json()).recoveryStatus, "UNKNOWN");
    assert.equal((await (await recover("cancel", suspendedKey)).json()).recoveryStatus, "CANCELLED");
    assert.equal(await Audit.countDocuments({ event: "COMPANY_ENTRY_REVERSED" }), 1);
  });
});
