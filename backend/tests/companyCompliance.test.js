const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const mongoose = require("mongoose");
const crypto = require("node:crypto");
const SecurityAudit = require("../models/SecurityAudit");
const setup = require("../routes/companyCompliance");

test("Company compliance", async (t) => {
  const uri = process.env.COMMERCE_TEST_URI;
  assert.match(uri || "", /^mongodb:\/\/127\.0\.0\.1:\d+\/\?replicaSet=[a-zA-Z0-9_-]+$/);
  await mongoose.connect(uri, { dbName: "compliance_" + new mongoose.Types.ObjectId() });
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
  const doc = {
    kind: "food",
    label: "Test kitchen",
    status: "submitted",
    reference: "TEST-REF",
    number: "",
    due: "2028-02-29",
    id: "",
    version: 0,
  };
  const pdf = "%PDF-1.7\ntest-only\n%%EOF";
  delete process.env.COMPANY_SETTINGS_KEY;
  assert.equal((await call(doc)).status, 503);
  process.env.COMPANY_SETTINGS_KEY = key;
  await t.test("Role and portal enforced", async () => {
    assert.equal((await call(doc, "", "", "admin")).status, 403);
    assert.equal((await call(null, "", "", "superadmin", "operations")).status, 403);
  });
  await t.test("Invalid records and files rejected", async () => {
    for (const patch of [
      { status: "verified" },
      { due: "2027-02-29" },
      { reference: "" },
      { status: "issued" },
      { kind: "bogus" },
      { extra: 1 },
    ]) {
      assert.equal((await call({ ...doc, ...patch })).status, 400);
    }
    assert.equal((await call(doc, "<script>")).status, 400);
    assert.equal((await call(doc, "x".repeat(5 * 1024 * 1024 + 8192))).status, 413);
  });
  const res = await call(doc, pdf);
  assert.equal(res.status, 201);
  const { record } = await res.json();
  const path = "/" + record.id + "/certificate";
  const rows = mongoose.connection.db.collection("companycompliance");
  await t.test("Encrypted at rest, private retrieval, board excludes bytes", async () => {
    const raw = await rows.findOne();
    assert.ok(!raw.details.value(true).includes(doc.reference));
    assert.ok(!raw.pdf.value(true).includes("test-only"));
    const list = await (await call()).json();
    assert.deepEqual(list.records, [record]);
    assert.equal((await call(null, "", path, "admin")).status, 403);
    const file = await call(null, "", path);
    assert.match(file.headers.get("cache-control"), /no-store/);
    assert.equal(await file.text(), pdf);
    assert.equal(await SecurityAudit.countDocuments({ targetId: raw._id }), 2);
  });
  const edit = { ...doc, id: record.id, version: 1, label: "Office kitchen" };
  await t.test("Failed audit rolls back changes", async (sub) => {
    sub.mock.method(SecurityAudit, "create", async () => {
      throw Error("Fail");
    });
    assert.equal((await call(edit, pdf)).status, 503);
    assert.equal((await rows.findOne()).version, 1);
    assert.equal((await call(null, "", path)).status, 503);
  });
  await t.test("Concurrent edits preserve existing PDF and block stale writes", async () => {
    const responses = await Promise.all([call(edit), call(edit)]);
    assert.deepEqual(responses.map((r) => r.status).sort(), [200, 409]);
    assert.equal(await (await call(null, "", path)).text(), pdf);
    assert.equal((await call({ ...edit, version: 2 }, pdf.replace("test-only", "new"))).status, 200);
    assert.match(await (await call(null, "", path)).text(), /new/);
  });
  await t.test("Wrong key blocks disclosure and updates", async () => {
    process.env.COMPANY_SETTINGS_KEY = crypto.randomBytes(32).toString("hex");
    assert.equal((await call()).status, 503);
    assert.equal((await call(null, "", path)).status, 503);
    assert.equal((await call(doc)).status, 503);
    assert.equal((await call({ ...edit, version: 3 })).status, 503);
  });
});
