
const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const express = require("express");
const jwt = require("jsonwebtoken");

const User = require("../../../models/User");
const Account = require("../models/FinanceAccount");
const Journal = require("../models/FinanceJournal");
const AdminSession = require("../../../models/AdminSession");

const {
  initializeAccounts
} = require("../services/financeJournal");

const {
  createAdminSession,
  revokeAdminSession
} = require("../../../utils/adminSessionService");

const router = require("../routes/finance");

test("Protected finance API isolation", async t => {
  const uri = process.env.COMMERCE_TEST_URI;

  assert.match(
    uri || "",
    /^mongodb:\/\/127\.0\.0\.1:\d+\/\?replicaSet=[a-zA-Z0-9_-]+$/
  );

  assert.ok(process.env.JWT_SECRET);

  const id = () => new mongoose.Types.ObjectId();

  await mongoose.connect(uri, {
    dbName: "finance_api_" + id()
  });

  t.after(() => mongoose.disconnect());

  const db = mongoose.connection.db;

  const company = id();
  const foreignCompany = id();

  const owner = {
    _id: id(),
    role: "superadmin",
    isActive: true,
    phone: "9000000001"
  };

  const admin = {
    _id: id(),
    role: "admin",
    isActive: true,
    phone: "9000000002"
  };

  const customer = {
    _id: id(),
    role: "customer",
    isActive: true,
    phone: "9000000003"
  };

  await User.collection.insertMany([
    owner, admin, customer
  ]);

  await AdminSession.init();
  await initializeAccounts(owner._id);

  await db.collection("companysettings").insertOne({
    _id: "platform-company",
    organizationId: company
  });

  await db.collection("organizations").insertMany([
    { _id: company, businessName: "Test Company" },
    { _id: foreignCompany, businessName: "Foreign Company" }
  ]);

  const bank = await Account.findOne({ code: "1010" });
  const capital = await Account.findOne({ code: "3000" });

  async function entry(reference, amount, companyId) {
    return Journal.create({
      reference,
      companyId,
      source: "OPENING_BALANCE",
      description: "Finance isolation test",
      postingDate: new Date(),
      postedBy: owner._id,
      lines: [
        {
          accountId: bank._id,
          debitPaise: amount,
          creditPaise: 0
        },
        {
          accountId: capital._id,
          debitPaise: 0,
          creditPaise: amount
        }
      ]
    });
  }

  await entry("LOCAL-001", 5000000, company);
  await entry("FOREIGN-001", 9000000, foreignCompany);
  await entry("LEGACY-001", 3000000, undefined);

  const ownerSid = await createAdminSession(
    owner, {}, "super-admin"
  );

  const adminSid = await createAdminSession(
    admin, {}, "operations"
  );

  function token(user, sid, portal) {
    return jwt.sign({
      userId: String(user._id),
      role: user.role,
      sid,
      portal,
      pwdVersion: 0
    }, process.env.JWT_SECRET, {
      algorithm: "HS256",
      expiresIn: "10m"
    });
  }

  const ownerToken = token(owner, ownerSid, "super-admin");
  const adminToken = token(admin, adminSid, "operations");
  const customerToken = token(customer);

  const app = express();
  app.use(express.json());
  app.use("/finance", router);

  const server = await new Promise(resolve => {
    const instance = app.listen(
      0, "127.0.0.1", () => resolve(instance)
    );
  });

  t.after(() => new Promise(resolve => server.close(resolve)));

  function call(path, authToken) {
    return fetch(
      "http://127.0.0.1:" +
      server.address().port +
      "/finance" + path,
      {
        headers: authToken
          ? { Authorization: "Bearer " + authToken }
          : {}
      }
    );
  }

  await t.test("Unauthenticated access blocked", async () => {
    for (const path of ["/journals", "/trial-balance"]) {
      assert.equal((await call(path)).status, 401);
    }
  });

  await t.test("Customer and Operations Admin blocked", async () => {
    for (const auth of [customerToken, adminToken]) {
      for (const path of ["/journals", "/trial-balance"]) {
        assert.equal((await call(path, auth)).status, 403);
      }
    }
  });

  await t.test("Journal listing excludes foreign and legacy records", async () => {
    const response = await call("/journals", ownerToken);
    assert.equal(response.status, 200);

    const data = await response.json();

    assert.equal(data.success, true);
    assert.equal(data.journals.length, 1);
    assert.equal(data.journals[0].reference, "LOCAL-001");
  });

  await t.test("Trial balance includes only registered company", async () => {
    const response = await call("/trial-balance", ownerToken);
    assert.equal(response.status, 200);

    const data = await response.json();

    assert.equal(data.balanced, true);
    assert.equal(data.summary.assetsPaise, "5000000");
    assert.equal(data.summary.equityPaise, "5000000");
    assert.equal(data.summary.debitPaise, "5000000");
    assert.equal(data.summary.creditPaise, "5000000");
  });

  await t.test("Company query cannot switch financial books", async () => {
    const response = await call(
      "/journals?companyId=" + foreignCompany,
      ownerToken
    );

    assert.equal(response.status, 200);

    const data = await response.json();

    assert.equal(data.journals.length, 1);
    assert.equal(data.journals[0].reference, "LOCAL-001");
  });

  await t.test("Company journal index exists", async () => {
    const indexes = await Journal.collection.indexes();

    assert.ok(indexes.some(i =>
      i.key.companyId === 1 &&
      i.key.postingDate === -1 &&
      i.key._id === -1
    ));
  });


  await t.test("Legacy service cannot access company journals", async () => {
    const {
      postJournal,
      reverseJournal
    } = require("../services/financeJournal");

    const local = await Journal.findOne({
      reference: "LOCAL-001"
    });

    const foreign = await Journal.findOne({
      reference: "FOREIGN-001"
    });

    for (const journal of [local, foreign]) {
      assert.ok(journal);

      await assert.rejects(
        reverseJournal(
          journal._id,
          "Unauthorized legacy reversal",
          owner._id
        ),
        /Journal cannot be reversed/
      );

      assert.equal(
        await Journal.countDocuments({
          reversalOf: journal._id
        }),
        0
      );
    }

    await assert.rejects(
      postJournal({
        companyId: company,
        source: "OPENING_BALANCE",
        reference: "OPENING-BLOCKED-001",
        lines: [
          {
            accountId: bank._id,
            debitPaise: 10000,
            creditPaise: 0
          },
          {
            accountId: capital._id,
            debitPaise: 0,
            creditPaise: 10000
          }
        ]
      }, owner._id),
      /Company journal requires dedicated finance service/
    );

    assert.equal(
      await Journal.countDocuments({
        reference: "OPENING-BLOCKED-001"
      }),
      0
    );
  });


  const { financialYear } =
    require("../services/financeVoucher");

  const postingDate = new Date();
  const fy = financialYear(postingDate);

  async function voucher(reference, companyId, sequence) {
    return Journal.create({
      reference,
      companyId,
      source: "CAPITAL_IN",
      description: "Voucher filter test",
      postingDate,
      postedBy: owner._id,
      voucherType: "REC",
      financialYear: fy,
      voucherSequence: sequence,
      voucherNumber:
        "REC/" + fy + "/" +
        String(sequence).padStart(6, "0"),
      lines: [
        {
          accountId: bank._id,
          debitPaise: 10000,
          creditPaise: 0
        },
        {
          accountId: capital._id,
          debitPaise: 0,
          creditPaise: 10000
        }
      ]
    });
  }

  const localVoucher = await voucher(
    "LOCAL-VOUCHER-001", company, 1
  );

  await voucher(
    "FOREIGN-VOUCHER-001", foreignCompany, 1
  );

  async function filtered(params) {
    const response = await call(
      "/journals?" + new URLSearchParams(params),
      ownerToken
    );

    assert.equal(response.status, 200);

    const data = await response.json();

    assert.equal(data.success, true);

    return data.journals;
  }

  await t.test("Receipt filter returns local vouchers only", async () => {
    const rows = await filtered({
      voucherType: "REC"
    });

    assert.equal(rows.length, 1);

    assert.equal(
      rows[0].reference,
      "LOCAL-VOUCHER-001"
    );
  });

  await t.test("Legacy filter preserves old company entries", async () => {
    const rows = await filtered({
      voucherType: "LEGACY"
    });

    assert.equal(rows.length, 1);

    assert.equal(
      rows[0].reference,
      "LOCAL-001"
    );
  });

  await t.test("Financial year filters posting dates", async () => {
    const rows = await filtered({
      financialYear: fy
    });

    assert.equal(rows.length, 2);

    const previous = Number(fy.slice(0, 4)) - 1;

    const oldYear = previous + "-" +
      String(previous + 1).slice(-2);

    assert.equal(
      (await filtered({
        financialYear: oldYear
      })).length,
      0
    );
  });

  await t.test("Voucher number search remains company scoped", async () => {
    const rows = await filtered({
      search: localVoucher.voucherNumber
    });

    assert.equal(rows.length, 1);

    assert.equal(
      rows[0].reference,
      "LOCAL-VOUCHER-001"
    );
  });

  await t.test("Search cannot expose foreign company records", async () => {
    assert.equal(
      (await filtered({
        search: "FOREIGN-VOUCHER-001"
      })).length,
      0
    );
  });

  await t.test("Search treats regex characters literally", async () => {
    assert.equal(
      (await filtered({
        search: "."
      })).length,
      0
    );
  });

  await t.test("Combined voucher filters work correctly", async () => {
    const rows = await filtered({
      voucherType: "REC",
      financialYear: fy,
      search: "LOCAL-VOUCHER"
    });

    assert.equal(rows.length, 1);

    assert.equal(
      rows[0].reference,
      "LOCAL-VOUCHER-001"
    );
  });

  await t.test("Invalid voucher filters rejected", async () => {
    for (const query of [
      "voucherType=UNKNOWN",
      "financialYear=2026-99",
      "financialYear=invalid",
      "search=%2A",
      "search=%20",
      "search=" + "A".repeat(101),
      "voucherType=REC&voucherType=PAY"
    ]) {
      const response = await call(
        "/journals?" + query,
        ownerToken
      );

      assert.equal(response.status, 400, query);
    }
  });

  await t.test("Voucher filters cannot bypass authentication", async () => {
    const path = "/journals?voucherType=REC";

    assert.equal(
      (await call(path)).status,
      401
    );

    for (const auth of [customerToken, adminToken]) {
      assert.equal(
        (await call(path, auth)).status,
        403
      );
    }
  });


  const crypto = require("node:crypto");

  async function utrVoucher(reference, companyId, utr) {
    return Journal.create({
      reference,
      companyId,
      source: "CAPITAL_IN",
      description: "UTR security testing",
      postingDate,
      postedBy: owner._id,
      voucherType: "REC",
      financialYear: fy,
      voucherSequence: 2,
      voucherNumber: "REC/" + fy + "/000002",
      externalReference: utr,
      requestKey: crypto.randomUUID(),
      requestFingerprint: crypto.randomBytes(32).toString("hex"),
      lines: [
        {
          accountId: bank._id,
          debitPaise: 10000,
          creditPaise: 0
        },
        {
          accountId: capital._id,
          debitPaise: 0,
          creditPaise: 10000
        }
      ]
    });
  }

  const localUtr = "BANK-UTR-LOCAL-2026.001";
  const foreignUtr = "BANK-UTR-FOREIGN-2026.001";

  await utrVoucher("LOCAL-UTR-001", company, localUtr);
  await utrVoucher("FOREIGN-UTR-001", foreignCompany, foreignUtr);

  await t.test("Bank UTR search returns local voucher", async () => {
    const rows = await filtered({ search: localUtr });

    assert.equal(rows.length, 1);
    assert.equal(rows[0].reference, "LOCAL-UTR-001");
    assert.equal(rows[0].externalReference, localUtr);
  });

  await t.test("Foreign company UTR remains private", async () => {
    const rows = await filtered({
      search: foreignUtr,
      companyId: String(foreignCompany)
    });

    assert.equal(rows.length, 0);
  });

  await t.test("Internal request fields remain private", async () => {
    const rows = await filtered({ search: localUtr });

    assert.equal(rows.length, 1);
    assert.equal(Object.hasOwn(rows[0], "requestKey"), false);
    assert.equal(Object.hasOwn(rows[0], "requestFingerprint"), false);
  });

  await t.test("UTR search treats dot literally", async () => {
    const rows = await filtered({
      search: localUtr.replace(".", "X")
    });

    assert.equal(rows.length, 0);
  });

  await t.test("UTR search supports combined filters", async () => {
    const rows = await filtered({
      search: localUtr,
      voucherType: "REC",
      financialYear: fy
    });

    assert.equal(rows.length, 1);
    assert.equal(rows[0].reference, "LOCAL-UTR-001");
  });

  await t.test("Search accepts maximum 100 characters", async () => {
    const rows = await filtered({
      search: "A".repeat(100)
    });

    assert.equal(rows.length, 0);
  });

  await t.test("UTR search requires authorized session", async () => {
    const path = "/journals?" +
      new URLSearchParams({ search: localUtr });

    assert.equal((await call(path)).status, 401);

    for (const auth of [adminToken, customerToken]) {
      assert.equal((await call(path, auth)).status, 403);
    }
  });


  const todayIST = new Date(Date.now() + 330 * 60000)
    .toISOString().slice(0, 10);

  const range = "?from=" + todayIST + "&to=" + todayIST;

  await t.test("Financial Books bank balance is company scoped", async () => {
    const response = await call("/books/bank" + range, ownerToken);
    assert.equal(response.status, 200);

    const data = await response.json();

    assert.equal(data.success, true);
    assert.equal(data.account.code, "1010");
    assert.equal(data.coverage, "POSTED_JOURNALS_ONLY");

    const trial = await (
      await call("/trial-balance", ownerToken)
    ).json();

    const bankRow = trial.rows.find(row => row.code === "1010");

    const expected =
      BigInt(bankRow.closingDebitPaise) -
      BigInt(bankRow.closingCreditPaise);

    assert.equal(data.summary.closingBalancePaise, String(expected));

    assert.ok(data.rows.every(row =>
      !row.reference.startsWith("FOREIGN") &&
      row.reference !== "LEGACY-001"
    ));
  });

  await t.test("Financial Books cash account is correct", async () => {
    const response = await call("/books/cash" + range, ownerToken);
    assert.equal(response.status, 200);

    const data = await response.json();

    assert.equal(data.account.code, "1000");
    assert.equal(data.summary.closingBalancePaise, "0");
  });

  await t.test("Financial Books ledger matches Bank Book", async () => {
    const bank = await (
      await call("/books/bank" + range, ownerToken)
    ).json();

    const ledger = await (
      await call(
        "/books/ledger" + range + "&account=1010",
        ownerToken
      )
    ).json();

    assert.deepEqual(ledger.summary, bank.summary);
    assert.deepEqual(ledger.rows, bank.rows);
  });

  await t.test("Financial Books Day Book is balanced", async () => {
    const response = await call("/books/day" + range, ownerToken);
    assert.equal(response.status, 200);

    const data = await response.json();

    assert.equal(data.summary.debitPaise, data.summary.creditPaise);
    assert.equal(data.summary.closingBalancePaise, null);
    assert.equal(data.account, null);
  });

  await t.test("Financial Books reject invalid filters", async () => {
    for (const path of [
      "/books/unknown" + range,
      "/books/bank",
      "/books/bank?from=2026-02-30&to=2026-03-01",
      "/books/bank?from=2026-12-31&to=2026-01-01",
      "/books/bank?from=2025-01-01&to=2026-12-31",
      "/books/bank" + range + "&page=0",
      "/books/bank" + range + "&page=1&page=2",
      "/books/ledger" + range + "&account=99999999",
      "/books/bank" + range + "&companyId=" + foreignCompany
    ]) {
      assert.equal((await call(path, ownerToken)).status, 400, path);
    }
  });

  await t.test("Financial Books require authorized Super Admin", async () => {
    for (const kind of ["cash", "bank", "day", "ledger"]) {
      const path = "/books/" + kind + range +
        (kind === "ledger" ? "&account=1010" : "");

      assert.equal((await call(path)).status, 401);
      assert.equal((await call(path, customerToken)).status, 403);
      assert.equal((await call(path, adminToken)).status, 403);
    }
  });

  await t.test("Financial Books are read-only", async () => {
    const before = await Journal.countDocuments();

    const response = await call("/books/bank" + range, ownerToken);
    assert.equal(response.status, 200);

    assert.equal(await Journal.countDocuments(), before);
  });


  await t.test("Financial export matches report totals", async () => {
    for (const kind of ["bank", "cash", "ledger", "day"]) {
      const filters = range +
        (kind === "ledger" ? "&account=1010" : "");

      const response = await call(
        "/books/" + kind + "/export" + filters,
        ownerToken
      );

      assert.equal(response.status, 200);

      const exported = await response.json();

      const report = await (
        await call("/books/" + kind + filters, ownerToken)
      ).json();

      assert.equal(exported.complete, true);
      assert.ok(exported.companyName);
      assert.equal(typeof exported.companyName, "string");

      const organization = await Journal.db.db
        .collection("organizations")
        .findOne({
          _id: new Journal.db.base.Types.ObjectId(
            exported.companyId
          )
        });

      assert.ok(organization);

      assert.equal(
        exported.companyName,
        organization.legalName?.trim() ||
        organization.businessName?.trim()
      );
      assert.equal(exported.hasMore, false);
      assert.equal(exported.rowCount, exported.rows.length);
      assert.deepEqual(exported.summary, report.summary);
      assert.equal(exported.period.timezone, "Asia/Kolkata");
    }
  });

  await t.test("Financial export preserves company isolation", async () => {
    const response = await call(
      "/books/day/export" + range, ownerToken
    );

    assert.equal(response.status, 200);

    const data = await response.json();

    assert.ok(data.rows.length > 0);

    for (const row of data.rows) {
      assert.ok(!row.reference.startsWith("FOREIGN"));
      assert.notEqual(row.reference, "LEGACY-001");
      assert.equal(row.requestKey, undefined);
      assert.equal(row.requestFingerprint, undefined);
    }
  });

  await t.test("Financial export requires authorized session", async () => {
    const path = "/books/bank/export" + range;

    assert.equal((await call(path)).status, 401);
    assert.equal((await call(path, customerToken)).status, 403);
    assert.equal((await call(path, adminToken)).status, 403);
  });

  await t.test("Financial export rejects unsafe filters", async () => {
    for (const path of [
      "/books/bank/export" + range + "&page=1",
      "/books/bank/export" + range + "&companyId=" + foreignCompany,
      "/books/bank/export",
      "/books/unknown/export" + range,
      "/books/ledger/export" + range
    ]) {
      assert.equal(
        (await call(path, ownerToken)).status,
        400,
        path
      );
    }
  });

  await t.test("Financial export does not create journals", async () => {
    const before = await Journal.countDocuments();

    const response = await call(
      "/books/day/export" + range, ownerToken
    );

    assert.equal(response.status, 200);
    assert.equal(await Journal.countDocuments(), before);
  });

  await t.test("Statements reconcile with company trial balance and are read-only", async () => {
    const count=await Journal.countDocuments();
    const response=await call("/statements"+range,ownerToken);
    assert.equal(response.status,200);
    const result=await response.json();
    const trial=await (await call("/trial-balance",ownerToken)).json();
    assert.equal(result.companyId,String(company));
    assert.equal(result.balanceSheet.assetsPaise,trial.summary.assetsPaise);
    assert.equal(result.balanceSheet.liabilitiesAndEquityPaise,result.balanceSheet.assetsPaise);
    assert.equal(await Journal.countDocuments(),count);
  });
  await t.test("Statements require owner and reject cross-company query",async()=>{
    const url="/statements"+range;
    assert.equal((await call(url)).status,401);
    assert.equal((await call(url,adminToken)).status,403);
    assert.equal((await call(url,customerToken)).status,403);
    assert.equal((await call(url+"&companyId="+foreignCompany,ownerToken)).status,400);
    assert.equal((await call("/statements?from=2026-02-30&to=2026-03-01",ownerToken)).status,400);
  });

  await t.test("Custom ledger scope is enforced in accounts, books and statements",async()=>{
    const local=await Account.create({code:"90000001",companyId:company,name:"Other Income",nameKey:"other income",type:"REVENUE",group:"OTHER_INCOME",createdBy:owner._id});
    const foreign=await Account.create({code:"90000002",companyId:foreignCompany,name:"Private Income",nameKey:"private income",type:"REVENUE",group:"OTHER_INCOME",createdBy:owner._id});
    const a=await (await call("/accounts",ownerToken)).json();
    assert.ok(a.accounts.some(x=>x.code===local.code));
    assert.ok(!a.accounts.some(x=>x.code===foreign.code));
    assert.equal((await call("/books/ledger"+range+"&account="+foreign.code,ownerToken)).status,400);
    assert.equal((await call("/books/ledger"+range+"&account="+local.code,ownerToken)).status,200);
    const statement=await (await call("/statements"+range,ownerToken)).json();
    assert.ok(statement.groups.REVENUE.some(x=>x.code===local.code));
    assert.ok(!statement.groups.REVENUE.some(x=>x.code===foreign.code));
    const trial=await (await call("/trial-balance",ownerToken)).json();
    assert.ok(trial.rows.some(x=>x.code===local.code));
    assert.ok(!trial.rows.some(x=>x.code===foreign.code));
  });

  await t.test("Expired Super Admin session blocked", async () => {
    const expiredSid = await createAdminSession(
      owner, {}, "super-admin"
    );

    await AdminSession.updateOne(
      { sessionId: expiredSid },
      {
        $set: {
          expiresAt: new Date(Date.now() - 60000)
        }
      }
    );

    const expiredToken = token(
      owner, expiredSid, "super-admin"
    );

    for (const path of ["/journals", "/trial-balance"]) {
      assert.equal(
        (await call(path, expiredToken)).status,
        401
      );
    }
  });

  await t.test("Revoked Super Admin session blocked", async () => {
    await revokeAdminSession(owner._id, ownerSid);

    for (const path of ["/journals", "/trial-balance"]) {
      assert.equal(
        (await call(path, ownerToken)).status,
        401
      );
    }
  });
});
