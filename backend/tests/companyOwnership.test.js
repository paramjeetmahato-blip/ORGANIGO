const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const mongoose = require("mongoose");
const crypto = require("node:crypto");
const SecurityAudit = require("../models/SecurityAudit");
const setup = require("../routes/companyOwnership");

test("Company ownership", async (t) => {
  const uri = process.env.COMMERCE_TEST_URI;
  assert.match(uri || "", /^mongodb:\/\/127\.0\.0\.1:\d+\/\?replicaSet=[a-zA-Z0-9_-]+$/);
  await mongoose.connect(uri, { dbName: "ownership_" + new mongoose.Types.ObjectId() });
  t.after(() => mongoose.disconnect());
  await SecurityAudit.init();
  const app = express();
  app.use(express.json());
  const userId = new mongoose.Types.ObjectId().toString();
  app.use((req, res, next) => {
    if (req.headers.role) req.user = { role: req.headers.role, portal: req.headers.portal, userId };
    next();
  });
  app.use(setup);
  const server = await new Promise((resolve) => {
    const instance = app.listen(0, "127.0.0.1", () => resolve(instance));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const url = "http://127.0.0.1:" + server.address().port;
  const key = crypto.randomBytes(32).toString("hex");
  const original = process.env.COMPANY_SETTINGS_KEY;
  t.after(() => {
    if (original === undefined) delete process.env.COMPANY_SETTINGS_KEY;
    else process.env.COMPANY_SETTINGS_KEY = original;
  });
  const call = (data, pdf = "", path = "", role = "superadmin", portal = "super-admin") =>
    fetch(url + path, {
      method: data ? "PUT" : "GET",
      headers: { role, portal, "Content-Type": "application/octet-stream" },
      body: data ? JSON.stringify(data) + "\n" + pdf : undefined,
    });
  const db = mongoose.connection.db;
  const _id = new mongoose.Types.ObjectId();
  const doc = {
    companyId: String(_id),
    id: "",
    version: 0,
    name: "Private founder",
    roles: ["Founder", "Director"],
    phone: "",
    email: "",
    paise: 100001,
    bps: 6000,
    joined: "2026-12-30",
    responsibilities: "Technology",
  };
  const pdf = "%PDF-1.4\nprivate test\n%%EOF";
  process.env.COMPANY_SETTINGS_KEY = key;
  await t.test("Portal, company binding and storage key", async () => {
    assert.equal((await call(null, "", "", "admin")).status, 403);
    assert.equal((await call(doc, "", "", "superadmin", "operations")).status, 403);
    assert.equal((await call(doc)).status, 409);
    await db.collection("companysettings").insertOne({ _id: "platform-company", organizationId: _id });
    await db.collection("organizations").insertOne({ _id, approvalStatus: "PENDING", isActive: false });
    assert.equal((await call({ ...doc, companyId: String(new mongoose.Types.ObjectId()) })).status, 409);
    delete process.env.COMPANY_SETTINGS_KEY;
    assert.equal((await call(doc)).status, 503);
    process.env.COMPANY_SETTINGS_KEY = key;
  });
  await t.test(
    "Reject injected permissions, invalid roles, dates, amounts and attachments",
    async () => {
      for (const change of [
        { userId },
        { roles: ["superadmin"] },
        { name: " " },
        { joined: "2026-02-30" },
        { paise: -1 },
        { bps: 22.2 },
        { bps: 10001 },
        { phone: "123" },
      ])
        assert.equal((await call({ ...doc, ...change })).status, 400);
      assert.equal((await call(doc, "html")).status, 400);
    },
  );
  const load = async () => await (await call()).json();
  await t.test("Create without granting account access or changing approval", async () => {
    assert.equal((await call(doc, pdf)).status, 200);
    const stored = await db.collection("companyownership").findOne();
    assert.ok(!stored.register.value(true).includes(doc.name));
    assert.equal(await db.collection("users").countDocuments(), 0);
    assert.equal(await db.collection("organizationmembers").countDocuments(), 0);
    assert.equal((await db.collection("organizations").findOne()).isActive, false);
  });
  const first = (await load()).people[0];
  const path = "/" + first.id + "/document";
  await t.test("Private document, conflict protection and ownership cap", async () => {
    assert.equal((await call(null, "", path, "admin")).status, 403);
    assert.equal(await (await call(null, "", path)).text(), pdf);
    assert.equal((await call(doc)).status, 409);
    assert.equal((await call({ ...doc, version: 1, bps: 4001 })).status, 400);
    const add = (name) => call({ ...doc, name, version: 1, bps: 4000 });
    assert.deepEqual((await Promise.all([add("A"), add("B")])).map((x) => x.status).sort(), [200, 409]);
    assert.equal((await load()).bps, 10000);
  });
  const edit = { ...doc, version: 2, id: first.id, bps: 5555, paise: 201 };
  await t.test("Audit failure rolls back edit and PDF", async (sub) => {
    sub.mock.method(SecurityAudit, "create", async () => {
      throw Error("unavailable");
    });
    assert.equal((await call(edit, pdf.replace("private", "replaced"))).status, 503);
    assert.equal((await load()).version, 2);
  });
  await t.test("Edit recalculates totals, keeps PDF and records history", async () => {
    assert.equal((await call(edit)).status, 200);
    const saved = await load();
    assert.equal(saved.paise, 100202);
    assert.equal(saved.bps, 9555);
    assert.equal(saved.history[0].beforeBps, 6000);
    assert.equal(saved.history.length, 3);
    assert.equal(await (await call(null, "", path)).text(), pdf);
    assert.equal(await SecurityAudit.countDocuments({ event: "COMPANY_OWNERSHIP_UPDATED" }), 3);
    process.env.COMPANY_SETTINGS_KEY = crypto.randomBytes(32).toString("hex");
    assert.equal((await call()).status, 503);
    assert.equal((await call(null, "", path)).status, 503);
  });
});
