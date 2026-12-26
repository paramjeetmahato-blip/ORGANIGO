const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const crypto = require("node:crypto");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const CustomerSession = require("../models/CustomerSession");
const { createSessionGrant } = require("../utils/customerSessionService");
const authenticateCustomer = require("../middleware/authenticateCustomer");
const router = require("../routes/customerSession");

process.env.JWT_SECRET = crypto.randomBytes(32).toString("hex");

test("cookie enrollment, access refresh, revoked grant replay and temporary outage", async t => {
  const account = { _id: "a".repeat(24), name: "Demo", role: "customer", isActive: true, passwordChangedAt: null };
  const records = new Map();
  let unavailable = false;
  t.mock.method(User, "findById", () => ({ select: async () => {
    if (unavailable) throw new Error("Database temporarily unavailable");
    return account;
  } }));
  t.mock.method(CustomerSession, "create", async value => {
    if (records.has(value._id)) throw Object.assign(new Error("Duplicate"), { code: 11000 });
    const row = { ...value, revokedAt: null };
    records.set(value._id, row);
    return row;
  });
  function matches(filter) {
    const row = records.get(filter._id);
    return row && (!filter.secretHash || filter.secretHash === row.secretHash) &&
      (!filter.userId || filter.userId === row.userId) &&
      (filter.passwordVersion === undefined || filter.passwordVersion === row.passwordVersion) &&
      (filter.revokedAt === undefined || !row.revokedAt) &&
      (!filter.expiresAt || row.expiresAt > filter.expiresAt.$gt) ? row : null;
  }
  t.mock.method(CustomerSession, "findOne", async filter => matches(filter));
  t.mock.method(CustomerSession, "exists", async filter => matches(filter));
  t.mock.method(CustomerSession, "updateOne", async (filter, update) => {
    const row = matches(filter);
    if (row) Object.assign(row, update.$set);
  });

  const app = express();
  app.use(express.json());
  app.use("/api/auth/customer-session", router);
  app.get("/profile", authenticateCustomer, (req, res) => res.json({ success: true }));
  const server = await new Promise(resolve => {
    const listener = app.listen(0, "127.0.0.1", () => resolve(listener));
  });
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = "http://127.0.0.1:" + server.address().port;
  const request = (action, body = {}, cookie = "", header = true) =>
    fetch(url + "/api/auth/customer-session/" + action, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(header ? { "X-Organigo-Session": "1" } : {}), ...(cookie ? { Cookie: cookie } : {}) },
      body: JSON.stringify(body)
    });

  const grant = createSessionGrant(account, process.env.JWT_SECRET);
  assert.equal((await request("start", { grant }, "", false)).status, 403);
  const started = await request("start", { grant });
  assert.equal(started.status, 200);
  assert.equal(started.headers.get("cache-control"), "no-store");
  const setCookie = started.headers.get("set-cookie");
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /Secure/i);
  assert.match(setCookie, /SameSite=Strict/i);
  const cookie = setCookie.split(";")[0];
  const session = await started.json();
  const access = jwt.verify(session.token, process.env.JWT_SECRET, { algorithms: ["HS256"] });
  assert.equal(access.exp - access.iat, 86400);
  const profile = () => fetch(url + "/profile", { headers: { Authorization: "Bearer " + session.token } });
  assert.equal((await profile()).status, 200);
  assert.equal((await request("start", { grant })).status, 409);
  assert.equal((await request("refresh", {}, cookie)).status, 200);

  unavailable = true;
  assert.equal((await request("refresh", {}, cookie)).status, 503);
  assert.equal((await profile()).status, 503);
  unavailable = false;

  assert.equal((await request("logout", { sessionId: "different-session" }, cookie)).status, 204);
  assert.equal((await request("refresh", {}, cookie)).status, 200);
  assert.equal((await request("logout", { sessionId: session.sessionId }, cookie)).status, 204);
  assert.equal((await request("refresh", {}, cookie)).status, 401);
  assert.equal((await profile()).status, 401);
  assert.equal((await request("start", { grant })).status, 409);
});
