const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const express = require("express");
const crypto = require("node:crypto");
const User = require("../../../models/User");
const Audit = require("../../../models/SecurityAudit");
const Journal = require("../models/FinanceJournal");
const { initializeAccounts } = require("../services/financeJournal");
const router = require("../routes/companyFinance");
const vault = require("../../../utils/companyVault")("ownership");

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
        "Content-Type": path === "/reverse" || path.startsWith("/ledgers") || path.startsWith("/recovery/") || path.startsWith("/period-control") || path.startsWith("/opening-readiness/") || (path.startsWith("/procurement/") && !["/procurement/invoices","/procurement/payments","/procurement/returns"].includes(path)) ? "application/json" : "application/octet-stream",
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
  await t.test("Posting kernel enforces owner and company, blocks preview writes, and rolls back journal and number on audit failure",async(sub)=>{
    const {beginPosting}=require("../services/postingEngine");
    const Account=require("../models/FinanceAccount");
    const beforeJournals=await Journal.countDocuments();
    const beforeCounters=await db.collection("financevouchercounters").countDocuments();
    const [bank,capital]=await Promise.all([Account.findOne({code:"1010"}),Account.findOne({code:"3000"})]);
    const data={reference:"BOOK-KERNEL-AUDIT-ROLLBACK",source:"CAPITAL_IN",description:"Kernel rollback test",
      contributorId:person,hasProof:false,lines:[{accountId:bank._id,debitPaise:100,creditPaise:0},{accountId:capital._id,debitPaise:0,creditPaise:100}]};
    await assert.rejects(mongoose.connection.transaction(session=>beginPosting({companyId:id(),actorId:actor,session})),{clientStatus:409});
    await assert.rejects(mongoose.connection.transaction(session=>beginPosting({companyId:org,actorId:id(),session})),/access denied/i);
    await assert.rejects(mongoose.connection.transaction(async session=>{
      const ctx=await beginPosting({companyId:org,actorId:actor,session,preview:true});
      return ctx.commit(data,new Date());
    }),{clientStatus:409});
    sub.mock.method(Audit,"create",async()=>{throw Error("kernel audit failed");});
    try{
      await assert.rejects(mongoose.connection.transaction(async session=>{
        const ctx=await beginPosting({companyId:org,actorId:actor,session});
        return ctx.commit(data,new Date());
      }),/kernel audit failed/);
    }finally{sub.mock.restoreAll();}
    assert.equal(await Journal.countDocuments(),beforeJournals);
    assert.equal(await db.collection("financevouchercounters").countDocuments(),beforeCounters);
  });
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

  await t.test("Advanced ledger types, status, history and posting race are protected", async () => {
    const Account=require("../models/FinanceAccount");
    const create=async(name,type,group)=>{
      const response=await call("/ledgers",JSON.stringify({companyId,name,type,group}));
      assert.equal(response.status,201);return (await response.json()).account;
    };
    const update=(a,isActive,patch={},role="superadmin",portal="super-admin")=>call("/ledgers/status",JSON.stringify({companyId,ledgerId:String(a._id),isActive,expectedVersion:a.statusVersion??0,reason:"Ledger availability reviewed",...patch}),role,portal);
    const count=await Journal.countDocuments();
    const asset=await create("Cold Storage Equipment","ASSET","FIXED_ASSET");
    await create("Equipment Financing","LIABILITY","LONG_TERM_LIABILITY");
    await create("Additional Equity Reserve","EQUITY","OTHER_EQUITY");
    assert.equal(await Journal.countDocuments(),count);
    const receipt={source:"MANUAL_INCOME",person:"",amount:"1",category:asset.code,reference:"INVALID-ASSET-001"};
    assert.equal((await send(receipt)).status,409);
    assert.equal((await update(asset,false,{},"admin")).status,403);
    assert.equal((await update(asset,false,{},"superadmin","operations")).status,403);
    assert.equal((await update(asset,false,{companyId:String(id())})).status,409);
    assert.equal((await update(asset,false,{reason:""})).status,400);
    const standard=await Account.findOne({code:"1010"});
    assert.equal((await update(standard,false)).status,404);
    const foreign=await Account.findOne({name:"Foreign Private Ledger"});
    assert.equal((await update(foreign,false)).status,404);
    assert.equal((await call("/ledgers/"+foreign._id+"/history")).status,404);
    const deactivated=await update(asset,false);assert.equal(deactivated.status,200);
    const inactive=(await deactivated.json()).account;assert.equal(inactive.isActive,false);assert.equal(inactive.statusVersion,1);
    assert.equal((await update(asset,false)).status,409);
    const activated=await update(inactive,true);assert.equal(activated.status,200);
    assert.equal((await activated.json()).account.statusVersion,2);
    const history=await (await call("/ledgers/"+asset._id+"/history")).json();
    assert.equal(history.events.length,3);
    assert.deepEqual(new Set(history.events.map(e=>e.event)),new Set(["LEDGER_CREATED","LEDGER_ACTIVATED","LEDGER_DEACTIVATED"]));
    assert.equal((await call("/ledgers/"+asset._id+"/history",null,"admin")).status,403);
    const used=await Account.findOne({name:"Other Income",companyId:org});
    assert.equal((await update(used,false)).status,409);
    assert.equal(await Journal.countDocuments(),count);
    const cash=await create("Temporary Income Category","REVENUE","OTHER_INCOME");
    const d=await update(cash,false);assert.equal(d.status,200);
    assert.equal((await send({...receipt,category:cash.code,reference:"INACTIVE-INCOME-001"})).status,409);
    const active=await update((await d.json()).account,true);assert.equal(active.status,200);
    const a=(await active.json()).account;
    const [post,retire]=await Promise.all([send({...receipt,category:cash.code,reference:"LEDGER-RACE-001"}),update(a,false)]);
    assert.ok((post.status===201&&retire.status===409)||(post.status===409&&retire.status===200),`${post.status}/${retire.status}`);
    const row=await Account.findById(cash._id);
    assert.equal(row.isActive,post.status===201);
    assert.equal(await Journal.countDocuments({companyId:org,"lines.accountId":row._id}),post.status===201?1:0);
  });

  await t.test("General journal preview, posting, recovery, isolation and reversal", async () => {
    const Account=require("../models/FinanceAccount");
    const asset=await Account.findOne({companyId:org,name:"Cold Storage Equipment"});
    const liability=await Account.findOne({companyId:org,name:"Equipment Financing"});
    const equity=await Account.findOne({companyId:org,name:"Additional Equity Reserve"});
    const foreign=await Account.findOne({name:"Foreign Private Ledger"});
    const payload={companyId,requestKey:crypto.randomUUID(),description:"Noncash equipment adjustment",externalReference:"EQUIP-001",lines:[
      {code:"5110",side:"DEBIT",amount:"2.25"},
      {code:asset.code,side:"DEBIT",amount:"3.75"},
      {code:liability.code,side:"CREDIT",amount:"6.00"}
    ]};
    const pdf="%PDF-1.4\nGeneral Journal proof\n%%EOF";
    const body=(data=payload,proof=pdf)=>JSON.stringify(data)+"\n"+proof;
    const preview="/general-journal/preview", post="/general-journal";
    const before=await recoveryCounts();
    const cashBefore=(await report()).cash;
    const sequence=(await counter("JRN"))?.sequence||0;
    assert.equal((await call(preview,body(), "admin")).status,403);
    assert.equal((await call(post,body(), "superadmin","operations")).status,403);
    assert.equal((await call(preview,body({...payload,companyId:String(id())}))).status,409);
    for(const code of ["1010","1000","1100","2100","2000","3000",equity.code,foreign.code]){
      assert.equal((await call(preview,body({...payload,lines:[{...payload.lines[0],code},...payload.lines.slice(1)]}))).status,409,code);
    }
    for(const patch of [{postedBy:String(actor)},{postingDate:"2026-04-01"},{lines:[...payload.lines.slice(0,2),{...payload.lines[2],amount:"5.99"}]},{lines:[{...payload.lines[0],code:asset.code},...payload.lines.slice(1)]}]){
      assert.equal((await call(preview,body({...payload,...patch}))).status,400);
    }
    const response=await call(preview,body());assert.equal(response.status,200);
    const reviewed=await response.json();
    assert.equal(reviewed.totalDebitPaise,"600");assert.equal(reviewed.totalCreditPaise,"600");assert.equal(reviewed.profitImpactPaise,"-225");assert.equal(reviewed.lines.length,3);
    assert.deepEqual(await recoveryCounts(),before);
    assert.equal((await counter("JRN"))?.sequence||0,sequence);
    const posted=await call(post,body());assert.equal(posted.status,201);
    const result=await posted.json();assert.equal(result.voucherType,"JRN");assert.match(result.reference,/^TXN-/);
    const row=await Journal.findById(result.id).lean();assert.equal(row.source,"GENERAL_JOURNAL");assert.equal(row.lines.length,3);
    assert.equal((await counter("JRN")).sequence,sequence+1);
    assert.equal(await db.collection("financeproofs").countDocuments({_id:row._id,companyId:org}),1);
    const retry=await call(post,body());assert.equal(retry.status,200);assert.equal((await retry.json()).id,result.id);
    assert.equal((await call(post,body({...payload,description:"Different adjustment"}))).status,409);
    assert.equal((await (await recover("status",payload.requestKey)).json()).id,result.id);
    const cancelledKey=crypto.randomUUID();
    assert.equal((await (await recover("cancel",cancelledKey)).json()).recoveryStatus,"CANCELLED");
    assert.equal((await call(post,body({...payload,requestKey:cancelledKey}))).status,409);
    assert.equal((await reverse(result.id)).status,201);
    assert.equal((await reverse(result.id)).status,409);
    const rev=await Journal.findOne({reversalOf:row._id}).lean();
    assert.deepEqual(rev.lines.map(l=>[l.debitPaise,l.creditPaise]),row.lines.map(l=>[l.creditPaise,l.debitPaise]));
    assert.equal((await report()).bank,before.bank);assert.equal((await report()).cash,cashBefore);
    assert.equal(await Journal.countDocuments({companyId:org,source:"GENERAL_JOURNAL"}),1);
  });

  await t.test("Opening balances are verified, single-active, company scoped and locked after activity", async () => {
    const openingCompany=id(), openingId=String(openingCompany), openingPerson=String(id()), secondPerson=String(id());
    const payload={companyId:openingId,requestKey:crypto.randomUUID(),contributorId:openingPerson,description:"Verified opening bank and capital",externalReference:"OPEN-001",lines:[
      {code:"1010",side:"DEBIT",amount:"100"},
      {code:"3000",side:"CREDIT",amount:"100"}
    ]};
    const pdf="%PDF-1.4\nVerified opening proof\n%%EOF";
    const body=(m=payload,p=pdf)=>JSON.stringify(m)+"\n"+p;
    const preview="/opening-balance/preview",post="/opening-balance";
    assert.equal((await call(preview,body({...payload,companyId}))).status,409);
    await db.collection("organizations").insertOne({_id:openingCompany,businessName:"Opening test",isActive:true,approvalStatus:"APPROVED"});
    await db.collection("companyownership").insertOne({_id:openingCompany,register:vault.seal(JSON.stringify({people:[{id:openingPerson,name:"Opening owner",paise:10000},{id:secondPerson,name:"Second owner",paise:10000}]}),openingCompany,"register")});
    await db.collection("companysettings").updateOne({_id:"platform-company"},{$set:{organizationId:openingCompany}});
    try{
      const reportBefore=await report();
      assert.equal(reportBefore.openingBalance.status,"AVAILABLE");
      assert.equal(reportBefore.bank,"0");
      assert.equal((await call(preview,body(),"admin")).status,403);
      assert.equal((await call(preview,body(payload,""))).status,400);
      assert.equal((await call(preview,body({...payload,contributorId:String(id())}))).status,409);
      assert.equal((await call(preview,body({...payload,postingDate:"2026-04-01"}))).status,400);
      assert.equal((await call(preview,body({...payload,lines:[{...payload.lines[0],code:"1100"},payload.lines[1]]}))).status,409);
      const before=await recoveryCounts();
      const response=await call(preview,body());assert.equal(response.status,200);
      const review=await response.json();
      assert.equal(review.totalDebitPaise,"10000");assert.equal(review.totalCreditPaise,"10000");
      assert.equal(review.profitImpactPaise,"0");
      assert.deepEqual(await recoveryCounts(),before);
      // Create a durable lock without consuming a voucher before racing opening requests.
      await recover("cancel",crypto.randomUUID(),{companyId:openingId});
      const [a,b]=await Promise.all([call(post,body()),call(post,body({...payload,requestKey:crypto.randomUUID()}))]);
      assert.deepEqual([a.status,b.status].sort(),[201,409]);
      const result=await (a.status===201?a:b).json();
      const row=await Journal.findById(result.id).select("+requestFingerprint").lean();
      assert.equal(row.source,"OPENING_BALANCE");assert.equal(row.hasProof,true);assert.equal(String(row.contributorId),openingPerson);
      assert.equal(await Journal.countDocuments({companyId:openingCompany}),1);
      const after=await report();assert.equal(after.bank,"10000");assert.equal(after.people[0].posted,"10000");assert.equal(after.openingBalance.journalId,result.id);
      const retry=await call(post,body({...payload,requestKey:row.requestKey}));assert.equal(retry.status,200);assert.equal((await retry.json()).id,result.id);
      assert.equal((await call(preview,body({...payload,requestKey:crypto.randomUUID()}))).status,409);
      const correct=id=>call("/reverse",JSON.stringify({id,companyId:openingId,reason:"Correct verified opening balance"}));
      assert.equal((await correct(result.id)).status,201);
      assert.equal((await correct(result.id)).status,409);
      assert.equal((await report()).openingBalance.status,"AVAILABLE");
      assert.equal((await report()).bank,"0");
      assert.equal((await report()).people[0].posted,"0");
      const {contributorId,...baseOpening}=payload;
      const multi={...baseOpening,requestKey:crypto.randomUUID(),capitalAllocations:[{contributorId:openingPerson,amount:"60"},{contributorId:secondPerson,amount:"40"}]};
      assert.equal((await call(preview,body({...multi,capitalAllocations:[{contributorId:openingPerson,amount:"99"}]}))).status,400);
      assert.equal((await call(preview,body({...multi,capitalAllocations:[{contributorId:String(id()),amount:"100"}]}))).status,409);
      const multiPreview=await call(preview,body(multi));assert.equal(multiPreview.status,200);assert.equal((await multiPreview.json()).capitalAllocations.length,2);
      const firstMulti=await call(post,body(multi));assert.equal(firstMulti.status,201);
      const firstMultiId=(await firstMulti.json()).id;
      let balances=await report();assert.equal(balances.people.find(p=>p.id===openingPerson).posted,"6000");assert.equal(balances.people.find(p=>p.id===secondPerson).posted,"4000");
      assert.equal((await correct(firstMultiId)).status,201);
      balances=await report();assert.ok(balances.people.every(p=>p.posted==="0"));
      const replacement=await call(post,body({...multi,requestKey:crypto.randomUUID()}));assert.equal(replacement.status,201);
      const replacementId=(await replacement.json()).id;
      assert.equal((await send({companyId:openingId,source:"CAPITAL_OUT",person:openingPerson,amount:"61",reference:"OPENING-CAPITAL-OVERDRAW"})).status,409);
      assert.equal((await send({...expense,companyId:openingId,reference:"OPENING-LOCK-EXPENSE",amount:"1"})).status,201);
      assert.equal((await report()).openingBalance.status,"LOCKED");
      assert.equal((await correct(replacementId)).status,409);
      assert.equal((await call(post,body({...payload,requestKey:crypto.randomUUID()}))).status,409);
    }finally{
      await db.collection("companysettings").updateOne({_id:"platform-company"},{$set:{organizationId:org}});
    }
  });

  await t.test("Opening readiness is company-scoped, read-only and validates stock revision",async()=>{
    const reviewCompany=id(), ownBranch=id(), foreignBranch=id(), product=id(), stock=id();
    await db.collection("organizations").insertOne({_id:reviewCompany,businessName:"Opening review",isActive:true,approvalStatus:"APPROVED"});
    await db.collection("branches").insertMany([{_id:ownBranch,organizationId:reviewCompany,branchName:"Own",branchType:"OWN",isActive:true},{_id:foreignBranch,organizationId:org,branchName:"Foreign",branchType:"OWN",isActive:true}]);
    await db.collection("products").insertOne({_id:product,name:"Review stock",sellerType:"ORGANIGO"});
    await db.collection("inventories").insertMany([{_id:stock,organizationId:reviewCompany,branchId:ownBranch,productId:product,stockUnit:"GRAM",quantityOnHand:2000,isActive:true,updatedAt:new Date()},{_id:id(),organizationId:org,branchId:foreignBranch,productId:product,stockUnit:"GRAM",quantityOnHand:5000,isActive:true,updatedAt:new Date()}]);
    await db.collection("suppliers").insertMany([{_id:id(),organizationId:reviewCompany,openingBalance:20},{_id:id(),organizationId:org,openingBalance:99}]);
    await db.collection("purchases").insertOne({_id:id(),organizationId:reviewCompany,branchId:ownBranch,status:"RECEIVED",dueAmount:50});
    await db.collection("orders").insertOne({_id:id(),store:{organizationId:reviewCompany,branchId:ownBranch},status:"Delivered",paymentStatus:"Pending"});
    await db.collection("companysettings").updateOne({_id:"platform-company"},{$set:{organizationId:reviewCompany}});
    try{
      const route="/opening-readiness",preview=route+"/preview";
      const before=await Journal.countDocuments();
      assert.equal((await call(route,null,"admin")).status,403);
      assert.equal((await call(route+"?companyId="+org)).status,400);
      const response=await call(route);assert.equal(response.status,200);
      const data=await response.json();assert.equal(data.snapshot.rows.length,1);assert.equal(data.snapshot.rows[0].id,String(stock));assert.equal(data.signals.supplierOpeningRecords,1);assert.equal(data.signals.receivedPurchaseDues,1);assert.equal(data.signals.deliveredPaymentExceptions,1);
      const payload={companyId:String(reviewCompany),snapshotKey:data.snapshot.key,values:[{inventoryId:String(stock),value:"450.25"}]};
      const result=await call(preview,JSON.stringify(payload));assert.equal(result.status,200);const value=await result.json();assert.equal(value.inventoryValuePaise,"45025");assert.equal(value.postingAllowed,false);
      assert.equal((await call(preview,JSON.stringify({...payload,companyId:String(org)}))).status,400);
      await db.collection("inventories").updateOne({_id:stock},{$set:{quantityOnHand:2001,updatedAt:new Date()}});
      assert.equal((await call(preview,JSON.stringify(payload))).status,409);
      assert.equal(await Journal.countDocuments(),before);
    }finally{await db.collection("companysettings").updateOne({_id:"platform-company"},{$set:{organizationId:org}});}
  });

  let lockedPaymentPayload,lockedReturnPayload;
  await t.test("Procurement supplier and exact purchase draft are company-scoped and never change stock or journals",async(sub)=>{
    const route="/procurement";
    const own=id(),foreign=id(),product=id(),stock=id(),foreignStock=id(),foreignSupplier=id();
    await db.collection("branches").insertMany([{_id:own,organizationId:org,branchName:"Procurement own",branchType:"OWN",isActive:true},{_id:foreign,organizationId:id(),branchName:"Foreign",branchType:"OWN",isActive:true}]);
    await db.collection("products").insertOne({_id:product,name:"Procurement test",sellerType:"ORGANIGO",isActive:true,catalogBranch:null});
    await db.collection("inventories").insertMany([{_id:stock,organizationId:org,branchId:own,productId:product,variantId:null,stockUnit:"GRAM",quantityOnHand:0,isActive:true},{_id:foreignStock,organizationId:id(),branchId:foreign,productId:product,variantId:null,stockUnit:"GRAM",quantityOnHand:100,isActive:true}]);
    await db.collection("suppliers").insertOne({_id:foreignSupplier,organizationId:id(),supplierName:"Foreign",isActive:true});
    const before=await recoveryCounts();
    assert.equal((await call(route+"/suppliers",null,"admin")).status,403);
    assert.equal((await call(route+"/suppliers?companyId="+org)).status,400);
    const input={companyId,requestKey:crypto.randomUUID(),name:"Procurement supplier",type:"FARMER",phone:""};
    const post=(type,body)=>call(route+"/"+type,JSON.stringify(body));
    assert.equal((await post("suppliers",{...input,openingBalance:5})).status,400);
    const created=await post("suppliers",input);assert.equal(created.status,201);
    const sup=(await created.json()).supplier;
    assert.equal((await post("suppliers",input)).status,200);
    assert.equal((await post("suppliers",{...input,name:"Changed"})).status,409);
    const found=await report(route+"/suppliers");
    assert.ok(found.rows.some(row=>row.id===sup.id));
    assert.ok(!found.rows.some(row=>row.id===String(foreignSupplier)));
    const items=await report(route+"/items?branchId="+own);
    assert.ok(items.rows.some(row=>row.id===String(stock)));
    assert.equal((await call(route+"/items?branchId="+foreign)).status,409);
    const payload={companyId,requestKey:crypto.randomUUID(),supplierId:sup.id,branchId:String(own),notes:"Purchase estimate",lines:[{inventoryId:String(stock),quantity:"2000",amount:"450.25"}]};
    assert.equal((await post("drafts",{...payload,supplierId:String(foreignSupplier)})).status,409);
    assert.equal((await post("drafts",{...payload,lines:[{...payload.lines[0],inventoryId:String(foreignStock)}]})).status,409);
    const draft=await post("drafts",payload);assert.equal(draft.status,201);
    const saved=(await draft.json()).draft;
    assert.equal(saved.totalPaise,45025);assert.equal(saved.status,"DRAFT");
    assert.equal((await post("drafts",payload)).status,200);
    assert.equal((await post("drafts",{...payload,notes:"Changed"})).status,409);
    const row=await db.collection("purchases").findOne({_id:new mongoose.Types.ObjectId(saved.id)});
    assert.equal(row.items[0].draftAmountPaise,45025);assert.equal(row.dueAmount,0);assert.equal(row.paidAmount,0);
    assert.equal((await db.collection("inventories").findOne({_id:stock})).quantityOnHand,0);
    const after=await recoveryCounts();
    assert.equal(after.journals,before.journals);assert.equal(after.proofs,before.proofs);assert.equal(after.bank,before.bank);assert.equal(after.sequence,before.sequence);
    assert.equal(await Audit.countDocuments({event:"COMPANY_SUPPLIER_CREATED",targetId:new mongoose.Types.ObjectId(sup.id)}),1);
    assert.equal(await Audit.countDocuments({event:"COMPANY_PURCHASE_DRAFT_CREATED",targetId:new mongoose.Types.ObjectId(saved.id)}),1);
    const receiptInput={companyId,draftId:saved.id,confirm:true};
    const savedId=new mongoose.Types.ObjectId(saved.id);
    const receipts=db.collection("goodsreceipts"),moves=db.collection("stockmovements");
    assert.equal((await post("receipts",{...receiptInput,quantity:2000})).status,400);
    assert.equal((await post("receipts",{...receiptInput,companyId:String(id())})).status,409);
    assert.equal((await call(route+"/receipts",JSON.stringify(receiptInput),"admin")).status,403);
    assert.equal((await call(route+"/receipts",JSON.stringify(receiptInput),"superadmin","operations")).status,403);
    await db.collection("inventories").updateOne({_id:stock},{$set:{stockUnit:"PIECE"}});
    assert.equal((await post("receipts",receiptInput)).status,409);
    await db.collection("inventories").updateOne({_id:stock},{$set:{stockUnit:"GRAM"}});
    sub.mock.method(Audit,"create",async()=>{throw Error("receipt audit failure");});
    try{assert.equal((await post("receipts",receiptInput)).status,503);}
    finally{sub.mock.restoreAll();}
    assert.equal(await receipts.countDocuments({_id:savedId}),0);
    assert.equal(await moves.countDocuments({referenceId:savedId}),0);
    assert.equal((await db.collection("inventories").findOne({_id:stock})).quantityOnHand,0);
    const attempts=await Promise.all([post("receipts",receiptInput),post("receipts",receiptInput)]);
    assert.deepEqual(attempts.map(r=>r.status).sort(),[200,201]);
    const results=await Promise.all(attempts.map(r=>r.json()));
    assert.equal(results[0].receipt.number,results[1].receipt.number);
    assert.equal(results[0].receipt.financialStatus,"INVOICE_NOT_POSTED");
    assert.equal((await post("receipts",receiptInput)).status,200);
    assert.equal(await receipts.countDocuments({_id:savedId}),1);
    assert.equal((await db.collection("inventories").findOne({_id:stock})).quantityOnHand,2000);
    assert.equal((await db.collection("inventories").findOne({_id:foreignStock})).quantityOnHand,100);
    const movement=await moves.findOne({referenceId:savedId});
    assert.equal(await moves.countDocuments({referenceId:savedId}),1);
    assert.equal(movement.movementType,"PURCHASE");assert.equal(movement.previousStock,0);assert.equal(movement.newStock,2000);
    assert.equal(await Audit.countDocuments({event:"COMPANY_GOODS_RECEIVED",targetId:savedId}),1);
    const current=await report(route+"/drafts");
    assert.equal(current.rows.find(r=>r.id===saved.id).status,"STOCK_RECEIVED");
    assert.equal(current.rows.find(r=>r.id===saved.id).receipt.number,results[0].receipt.number);
    assert.equal((await (await post("drafts",payload)).json()).draft.status,"STOCK_RECEIVED");
    assert.equal((await report("/opening-readiness")).signals.unbilledGoodsReceipts,1);
    const physical=await recoveryCounts();
    assert.equal(physical.journals,before.journals);assert.equal(physical.proofs,before.proofs);assert.equal(physical.bank,before.bank);assert.equal(physical.sequence,before.sequence);
    const draftAfter=await db.collection("purchases").findOne({_id:savedId});
    assert.equal(draftAfter.dueAmount,0);assert.equal(draftAfter.paidAmount,0);assert.equal(draftAfter.status,"DRAFT");
    assert.equal((await post("drafts",{...payload,requestKey:crypto.randomUUID(),notes:"Pending full receipt for period test"})).status,201);
    const invoiceRoute=route+"/invoices";
    const meta={companyId,receiptId:saved.id,invoiceNumber:"SUP-2027-001",invoiceDate:require("../services/financePeriod").istDay(new Date()),total:"455.20",confirmNoSeparateCharges:true,lines:[{inventoryId:String(stock),amount:"455.20"}]};
    const proof="%PDF-1.4\nInvoice test\n%%EOF";
    const submit=(data=meta,role="superadmin",portal="super-admin")=>call(invoiceRoute,JSON.stringify(data)+"\n"+proof,role,portal);
    const oldMode=process.env.ACCOUNTING_PURCHASE_TEST_MODE;
    delete process.env.ACCOUNTING_PURCHASE_TEST_MODE;
    assert.equal((await submit()).status,409);
    process.env.ACCOUNTING_PURCHASE_TEST_MODE="1";
    try{
      assert.equal((await submit(meta,"admin")).status,403);
      assert.equal((await submit(meta,"superadmin","operations")).status,403);
      assert.equal((await submit({...meta,companyId:String(id())})).status,409);
      assert.equal((await submit({...meta,total:"1.00"})).status,400);
      assert.equal((await submit({...meta,confirmNoSeparateCharges:false})).status,400);
      assert.equal((await submit({...meta,lines:[{inventoryId:String(foreignStock),amount:"455.20"}]})).status,409);
      await db.collection("inventories").updateOne({_id:stock},{$set:{quantityOnHand:1999}});
      assert.equal((await submit()).status,409);
      await db.collection("inventories").updateOne({_id:stock},{$set:{quantityOnHand:2000}});
      let reachedInvoiceAudit=false;
      sub.mock.method(Audit,"create",async()=>{reachedInvoiceAudit=true;throw Error("invoice audit failure");});
      try{assert.equal((await submit()).status,503);}
      finally{sub.mock.restoreAll();}
      assert.equal(reachedInvoiceAudit,true,"Invoice must reach the injected audit failure");
      assert.equal(await db.collection("purchaseinvoices").countDocuments({_id:savedId}),0);
      assert.equal(await Journal.countDocuments({companyId:org,source:"PURCHASE"}),0);
      assert.equal((await db.collection("inventories").findOne({_id:stock})).financeStockHold,undefined);
      assert.equal(await db.collection("inventorycostpositions").countDocuments({_id:stock}),0);
      const results=await Promise.all([submit(),submit()]);
      assert.deepEqual(results.map(r=>r.status).sort(),[200,201]);
      const posted=(await results[0].json()).invoice;
      assert.equal(posted.totalPaise,45520);
      assert.equal(posted.paymentStatus,"UNPAID");
      assert.equal((await submit({...meta,invoiceNumber:"OTHER"})).status,409);
      const journal=await Journal.findById(posted.journalId).lean();
      const Account=require("../models/FinanceAccount");
      const accountMap=new Map((await Account.find({code:{$in:["1100","2000"]}})).map(a=>[a.code,String(a._id)]));
      assert.equal(journal.source,"PURCHASE");
      assert.equal(String(journal.branchId),String(own));
      assert.deepEqual(journal.lines.map(l=>[String(l.accountId),l.debitPaise,l.creditPaise]),[[accountMap.get("1100"),45520,0],[accountMap.get("2000"),0,45520]]);
      assert.equal(await db.collection("financeproofs").countDocuments({_id:journal._id,companyId:org}),1);
      assert.equal(await db.collection("purchaseinvoices").countDocuments({_id:savedId}),1);
      const updated=await db.collection("inventories").findOne({_id:stock});
      assert.equal(updated.quantityOnHand,2000);
      assert.equal(updated.financeStockHold,true);
      const position=await db.collection("inventorycostpositions").findOne({_id:stock,organizationId:org});
      assert.equal(position.quantity,2000);assert.equal(position.totalPaise,45520);assert.equal(position.receiptCount,1);assert.equal(position.returnCount,0);
      assert.equal(updated.financeCostRevision,1);
      await assert.rejects(mongoose.connection.transaction(async session=>{
       await db.collection("inventories").updateOne({_id:stock},{$inc:{quantityOnHand:-1}},{session});
       await require("../../inventory/services/stockMovements").recordMovement(updated,2000,1999,{kind:"adjustment",actor},session);
      }),/Costed stock is held/);
      assert.equal((await db.collection("inventories").findOne({_id:stock})).quantityOnHand,2000);
      assert.equal((await report("/opening-readiness")).signals.unbilledGoodsReceipts,0);
      assert.equal((await report(route+"/drafts")).rows.find(r=>r.id===saved.id).receipt.financialStatus,"INVOICE_POSTED");
      assert.equal((await reverse(posted.journalId)).status,404);
      // A second controlled receipt/invoice for the same supplier; payment allocation must not change stock.
      const secondDraftResponse=await post("drafts",{...payload,requestKey:crypto.randomUUID(),notes:"Second invoice for payment allocation"});
      assert.equal(secondDraftResponse.status,201);
      const secondDraft=(await secondDraftResponse.json()).draft;
      assert.equal((await post("receipts",{companyId,draftId:secondDraft.id,confirm:true})).status,201);
      const secondInvoice=await submit({...meta,receiptId:secondDraft.id,invoiceNumber:"SUP-2027-002"});
      assert.equal(secondInvoice.status,201);
      const bankBefore=BigInt((await report()).bank);
      const paymentRoute=route+"/payments";
      const pay={companyId,supplierId:sup.id,reference:"PAY-TEST-001",fund:"1010",total:"150.00",confirmPaid:true,
       allocations:[{invoiceId:saved.id,amount:"100.00"},{invoiceId:secondDraft.id,amount:"50.00"}]};
      const payBody=data=>JSON.stringify(data)+"\n"+proof;
      const payCall=(data=pay,role="superadmin",portal="super-admin")=>call(paymentRoute,payBody(data),role,portal);
      assert.equal((await payCall(pay,"admin")).status,403);
      assert.equal((await payCall(pay,"superadmin","operations")).status,403);
      assert.equal((await payCall({...pay,companyId:String(id())})).status,409);
      assert.equal((await payCall({...pay,supplierId:String(foreignSupplier)})).status,409);
      assert.equal((await payCall({...pay,total:"149.99"})).status,400);
      assert.equal((await payCall({...pay,total:"456.00",allocations:[{invoiceId:saved.id,amount:"456.00"}]})).status,409);
      assert.equal((await payCall({...pay,total:"150.00",allocations:[{invoiceId:String(id()),amount:"150.00"}]})).status,409);
      if(BigInt((await report()).cash)<15000n)assert.equal((await payCall({...pay,fund:"1000"})).status,409);
      sub.mock.method(Audit,"create",async()=>{throw Error("supplier payment audit failure");});
      try{assert.equal((await payCall()).status,503);}finally{sub.mock.restoreAll();}
      assert.equal(await db.collection("supplierpayments").countDocuments({organizationId:org}),0);
      assert.equal(await Journal.countDocuments({companyId:org,source:"SUPPLIER_PAYMENT"}),0);
      assert.equal(BigInt((await report()).bank),bankBefore);
      const paymentResults=await Promise.all([payCall(),payCall()]);
      assert.deepEqual(paymentResults.map(r=>r.status).sort(),[200,201]);
      const paid=(await paymentResults[0].json()).payment;
      assert.equal(paid.totalPaise,15000);
      assert.equal((await payCall({...pay,reference:"pay-test-001"})).status,200);
      assert.equal((await payCall({...pay,reference:"PAY-TEST-001",fund:"1000"})).status,409);
      const paymentJournal=await Journal.findById(paid.journalId).lean();
      const bankAccount=await Account.findOne({code:"1010"});
      assert.equal(paymentJournal.source,"SUPPLIER_PAYMENT");assert.equal(paymentJournal.voucherType,"PAY");
      assert.deepEqual(paymentJournal.lines.map(l=>[String(l.accountId),l.debitPaise,l.creditPaise]),[[accountMap.get("2000"),15000,0],[String(bankAccount._id),0,15000]]);
      assert.equal(await db.collection("financeproofs").countDocuments({_id:paymentJournal._id,companyId:org}),1);
      assert.equal((await reverse(paid.journalId)).status,404);
      const statementRoute=route+"/payables?supplierId="+sup.id;
      let statement=await report(statementRoute);
      assert.deepEqual(statement.summary,{billedPaise:"91040",paidPaise:"15000",returnedPaise:"0",duePaise:"76040"});
      assert.equal(statement.rows.find(r=>r.id===saved.id).duePaise,35520);
      assert.equal(statement.rows.find(r=>r.id===secondDraft.id).duePaise,40520);
      assert.equal((await call(route+"/payables?supplierId="+foreignSupplier)).status,409);
      assert.equal((await call(statementRoute,null,"admin")).status,403);
      const settle={...pay,reference:"PAY-TEST-002",total:"355.20",allocations:[{invoiceId:saved.id,amount:"355.20"}]};
      const attemptsPay=await Promise.all([payCall(settle),payCall({...settle,reference:"PAY-TEST-003"})]);
      assert.deepEqual(attemptsPay.map(r=>r.status).sort(),[201,409]);
      statement=await report(statementRoute);
      assert.deepEqual(statement.summary,{billedPaise:"91040",paidPaise:"50520",returnedPaise:"0",duePaise:"40520"});
      assert.equal(statement.rows.find(r=>r.id===saved.id).paymentStatus,"PAID");
      assert.equal(statement.rows.find(r=>r.id===secondDraft.id).paymentStatus,"PARTIAL");
      assert.equal((await report(route+"/drafts")).rows.find(r=>r.id===saved.id).receipt.invoice.paymentStatus,"PAID");
      assert.equal((await report(route+"/payments?supplierId="+sup.id)).rows.length,2);
      assert.equal(BigInt((await report()).bank),bankBefore-50520n);
      assert.equal((await db.collection("inventories").findOne({_id:stock})).quantityOnHand,4000);
      assert.equal((await db.collection("inventorycostpositions").findOne({_id:stock})).totalPaise,91040);
      lockedPaymentPayload=payBody({...pay,reference:"PAY-LOCKED",total:"1.00",allocations:[{invoiceId:secondDraft.id,amount:"1.00"}]});
      const returnRoute=route+"/returns";
      const ret={companyId,invoiceId:secondDraft.id,noteNumber:"DN-TEST-001",total:"227.60",confirmReturned:true,lines:[{inventoryId:String(stock),quantity:"1000"}]};
      const returnCall=(data=ret,role="superadmin",portal="super-admin")=>call(returnRoute,payBody(data),role,portal);
      assert.equal((await returnCall(ret,"admin")).status,403);
      assert.equal((await returnCall(ret,"superadmin","operations")).status,403);
      assert.equal((await returnCall({...ret,companyId:String(id())})).status,409);
      assert.equal((await returnCall({...ret,invoiceId:String(id())})).status,409);
      assert.equal((await returnCall({...ret,invoiceId:saved.id})).status,409);
      assert.equal((await returnCall({...ret,total:"227.59"})).status,409);
      assert.equal((await returnCall({...ret,confirmReturned:false})).status,400);
      assert.equal((await returnCall({...ret,lines:[{inventoryId:String(foreignStock),quantity:"1000"}]})).status,409);
      await db.collection("inventories").updateOne({_id:stock},{$set:{quantityOnHand:3999}});
      assert.equal((await returnCall()).status,409);
      await db.collection("inventories").updateOne({_id:stock},{$set:{quantityOnHand:4000}});
      sub.mock.method(Audit,"create",async()=>{throw Error("return audit failure");});
      try{assert.equal((await returnCall()).status,503);}finally{sub.mock.restoreAll();}
      assert.equal(await db.collection("purchasereturns").countDocuments({organizationId:org}),0);
      assert.equal(await Journal.countDocuments({companyId:org,source:"PURCHASE_RETURN"}),0);
      assert.equal((await db.collection("inventories").findOne({_id:stock})).quantityOnHand,4000);
      assert.equal((await db.collection("inventorycostpositions").findOne({_id:stock})).totalPaise,91040);
      const retResults=await Promise.all([returnCall(),returnCall()]);
      assert.deepEqual(retResults.map(r=>r.status).sort(),[200,201]);
      const returned=(await retResults[0].json()).purchaseReturn;
      assert.equal(returned.totalPaise,22760);
      assert.equal((await returnCall({...ret,noteNumber:"dn-test-001"})).status,200);
      assert.equal((await returnCall({...ret,total:"227.61"})).status,409);
      const retJournal=await Journal.findById(returned.journalId).lean();
      assert.equal(retJournal.source,"PURCHASE_RETURN");assert.equal(retJournal.voucherType,"JRN");
      assert.deepEqual(retJournal.lines.map(l=>[String(l.accountId),l.debitPaise,l.creditPaise]),[[accountMap.get("2000"),22760,0],[accountMap.get("1100"),0,22760]]);
      assert.equal(await db.collection("financeproofs").countDocuments({_id:retJournal._id,companyId:org}),1);
      assert.equal((await reverse(returned.journalId)).status,404);
      assert.equal((await db.collection("inventories").findOne({_id:stock})).quantityOnHand,3000);
      const afterReturn=await db.collection("inventorycostpositions").findOne({_id:stock});
      assert.equal(afterReturn.totalPaise,68280);assert.equal(afterReturn.returnCount,1);
      assert.equal(await db.collection("stockmovements").countDocuments({referenceId:new mongoose.Types.ObjectId(returned.id),movementType:"PURCHASE_RETURN",quantity:1000}),1);
      statement=await report(statementRoute);
      assert.deepEqual(statement.summary,{billedPaise:"91040",paidPaise:"50520",returnedPaise:"22760",duePaise:"17760"});
      assert.equal(statement.rows.find(r=>r.id===secondDraft.id).duePaise,17760);
      assert.equal((await report(route+"/return-items?invoiceId="+secondDraft.id)).rows[0].returnedQuantity,1000);
      assert.equal((await call(route+"/return-items?invoiceId="+String(id()))).status,409);
      assert.equal((await report(route+"/returns?supplierId="+sup.id)).rows.length,1);
      assert.equal((await payCall({...pay,reference:"PAY-OVER-RETURN",total:"200.00",allocations:[{invoiceId:secondDraft.id,amount:"200.00"}]})).status,409);
      assert.equal((await returnCall({...ret,noteNumber:"DN-OVER-BALANCE"})).status,409);
      assert.equal(BigInt((await report()).bank),bankBefore-50520n);
      // A later receipt is costed after a prior return, then returned in full.
      const thirdDraftResponse=await post("drafts",{...payload,requestKey:crypto.randomUUID(),notes:"Invoice after return"});
      assert.equal(thirdDraftResponse.status,201);
      const thirdDraft=(await thirdDraftResponse.json()).draft;
      assert.equal((await post("receipts",{companyId,draftId:thirdDraft.id,confirm:true})).status,201);
      assert.equal((await submit({...meta,receiptId:thirdDraft.id,invoiceNumber:"SUP-2027-003"})).status,201);
      const full={...ret,invoiceId:thirdDraft.id,total:"455.20",lines:[{inventoryId:String(stock),quantity:"2000"}]};
      const fullResults=await Promise.all([returnCall({...full,noteNumber:"DN-FULL-001"}),returnCall({...full,noteNumber:"DN-FULL-002"})]);
      assert.deepEqual(fullResults.map(r=>r.status).sort(),[201,409]);
      statement=await report(statementRoute);
      assert.deepEqual(statement.summary,{billedPaise:"136560",paidPaise:"50520",returnedPaise:"68280",duePaise:"17760"});
      assert.equal(statement.rows.find(r=>r.id===thirdDraft.id).paymentStatus,"RETURNED");
      assert.equal((await db.collection("inventories").findOne({_id:stock})).quantityOnHand,3000);
      const finalCost=await db.collection("inventorycostpositions").findOne({_id:stock});
      assert.equal(finalCost.totalPaise,68280);assert.equal(finalCost.receiptCount,3);assert.equal(finalCost.returnCount,2);
      assert.equal((await db.collection("inventories").findOne({_id:stock})).financeCostRevision,5);
      const reviewRoute="/procurement-reconciliation";
      assert.equal((await call(reviewRoute,null,"admin")).status,403);
      assert.equal((await call(reviewRoute,null,"superadmin","operations")).status,403);
      assert.equal((await call(reviewRoute+"?companyId="+foreign)).status,400);
      const reviewBefore=await recoveryCounts();
      const review=await report(reviewRoute);
      assert.equal(review.companyId,String(org));assert.equal(review.readOnly,true);
      assert.equal(review.amounts.purchased,"136560");assert.equal(review.amounts.returned,"68280");
      assert.equal(review.amounts.paid,"50520");assert.equal(review.amounts.due,"17760");
      assert.equal(review.amounts.costed,"68280");
      assert.equal((await call(reviewRoute+"?valuationPage=0")).status,400);
      assert.equal((await call(reviewRoute+"?valuationPage=1&valuationPage=2")).status,400);
      const val=review.valuation.rows.find(r=>r.id===String(stock));
      assert.equal(val.carryingPaise,"68280");assert.equal(val.costedQuantity,3000);assert.equal(val.physicalQuantity,3000);
      assert.deepEqual(val.rate,{unit:"kg",paise:"22760"});
      assert.equal(val.branchName,"Procurement own");assert.equal(val.recordStatus,"MATCHED_RECORD");
      const nextVal=await report(reviewRoute+"?valuationPage=2");
      assert.equal(nextVal.valuation.page,2);
      assert.equal(nextVal.amounts.costed,review.amounts.costed);
      assert.ok(!nextVal.valuation.rows.length);
      assert.equal(review.exceptions.some(e=>["JOURNAL_OR_PROOF_MISMATCH","SOURCE_MOVEMENT_MISMATCH","COST_POSITION_MISMATCH","PHYSICAL_STOCK_MISMATCH","MOVEMENT_HISTORY_MISMATCH"].includes(e.code)),false);
      assert.deepEqual(await recoveryCounts(),reviewBefore);
      await db.collection("inventories").updateOne({_id:stock},{$set:{quantityOnHand:2999}});
      try{
       const mismatch=await report(reviewRoute);
       assert.equal(mismatch.status,"REVIEW_REQUIRED");
       assert.ok(mismatch.exceptions.some(e=>e.code==="PHYSICAL_STOCK_MISMATCH"));
       assert.equal(mismatch.valuation.rows.find(r=>r.id===String(stock)).recordStatus,"REVIEW_REQUIRED");
      }finally{await db.collection("inventories").updateOne({_id:stock},{$set:{quantityOnHand:3000}});}
      lockedReturnPayload=payBody({...ret,noteNumber:"DN-LOCKED",total:"0.22",lines:[{inventoryId:String(stock),quantity:"1"}]});


    }finally{if(oldMode===undefined)delete process.env.ACCOUNTING_PURCHASE_TEST_MODE;else process.env.ACCOUNTING_PURCHASE_TEST_MODE=oldMode;}

  });

  await t.test("Year-end review uses company scope, reconciles and does not post or lock", async()=>{
    const route="/year-end-review";
    const before=await recoveryCounts();
    const lockBefore=await db.collection("companyfinancelocks").findOne({_id:org});
    assert.equal((await call(route,null,"admin")).status,403);
    assert.equal((await call(route,null,"superadmin","operations")).status,403);
    assert.equal((await call(route+"?companyId="+String(id()))).status,400);
    assert.equal((await call(route+"?year=9998")).status,400);
    const response=await call(route);
    assert.equal(response.status,200);
    const data=await response.json();
    assert.equal(data.companyId,String(org));
    assert.equal(data.postingAllowed,false);
    assert.equal(data.reviewOnly,true);
    assert.equal(data.coverage,"POSTED_JOURNALS_ONLY");
    assert.equal(data.balanceSheet.assetsPaise,data.balanceSheet.liabilitiesAndEquityPaise);
    assert.equal(BigInt(data.cashFlow.openingPaise)+BigInt(data.cashFlow.netMovementPaise),BigInt(data.cashFlow.closingPaise));
    assert.deepEqual(await recoveryCounts(),before);
    assert.deepEqual(await db.collection("companyfinancelocks").findOne({_id:org}),lockBefore);
  });

  await t.test("Period lock is scoped, audited and blocks new vouchers without blocking recovery", async()=>{
    const read=()=>report("/period-control");
    const postPeriod=body=>call("/period-control",JSON.stringify(body));
    const initial=await read();
    assert.equal(initial.period.lockedThrough,null);
    assert.equal((await call("/period-control",null,"admin")).status,403);
    assert.equal((await call("/period-control",null,"superadmin","operations")).status,403);
    assert.equal((await call("/period-control?companyId="+String(id()))).status,400);
    const key=crypto.randomUUID(),entry=recoveryEntry(key);
    const original=await call("",entry);assert.equal(original.status,201);
    const originalData=await original.json();
    const change={companyId,action:"LOCK",lockedThrough:initial.todayIST,expectedVersion:initial.period.version,expectedLockedThrough:null,reason:"Reviewed period control test"};
    assert.equal((await postPeriod({...change,companyId:String(id())})).status,409);
    const closed=await postPeriod(change);assert.equal(closed.status,200);
    const locked=await read();
    assert.equal(locked.period.lockedThrough,initial.todayIST);
    if(lockedPaymentPayload){
     const oldMode=process.env.ACCOUNTING_PURCHASE_TEST_MODE;
     process.env.ACCOUNTING_PURCHASE_TEST_MODE="1";
     try{assert.equal((await call("/procurement/payments",lockedPaymentPayload)).status,409);assert.equal((await call("/procurement/returns",lockedReturnPayload)).status,409);}
     finally{if(oldMode===undefined)delete process.env.ACCOUNTING_PURCHASE_TEST_MODE;else process.env.ACCOUNTING_PURCHASE_TEST_MODE=oldMode;}
    }

    const receiptDrafts=(await report("/procurement/drafts")).rows;
    const pending=receiptDrafts.find(d=>d.status==="DRAFT");
    const received=receiptDrafts.find(d=>d.status==="STOCK_RECEIVED");
    assert.ok(pending&&received);
    const receive=d=>call("/procurement/receipts",JSON.stringify({companyId,draftId:d.id,confirm:true}));
    assert.equal((await receive(pending)).status,409);
    assert.equal((await receive(received)).status,200); // Recovery, not a second stock receipt.

    assert.equal(locked.events[0].event,"PERIOD_LOCKED");
    assert.equal((await postPeriod(change)).status,409);
    const before=await recoveryCounts();
    const newEntry=recoveryEntry(crypto.randomUUID());
    assert.equal((await call("/preview",newEntry)).status,409);
    assert.equal((await call("",newEntry)).status,409);
    assert.equal((await reverse(originalData.id)).status,409);
    const replay=await call("",entry);assert.equal(replay.status,200);
    assert.equal((await replay.json()).voucherNumber,originalData.voucherNumber);
    assert.deepEqual(await recoveryCounts(),before);
    const reopened=await postPeriod({...change,action:"REOPEN",lockedThrough:null,expectedVersion:locked.period.version,expectedLockedThrough:locked.period.lockedThrough,reason:"Reopen after control test"});
    assert.equal(reopened.status,200);
    const after=await read();
    assert.equal(after.period.lockedThrough,null);
    assert.equal(after.events[0].event,"PERIOD_REOPENED");
    assert.equal(after.events[1].event,"PERIOD_LOCKED");
    assert.equal(await Audit.countDocuments({event:"COMPANY_PERIOD_LOCKED",targetId:org}),1);
    assert.equal(await Audit.countDocuments({event:"COMPANY_PERIOD_REOPENED",targetId:org}),1);
    assert.equal(await Journal.countDocuments(),before.journals);
    assert.equal((await call("/preview",newEntry)).status,200);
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
    assert.equal(await Audit.countDocuments({ event: "COMPANY_ENTRY_REVERSED" }), 4);
  });
});
