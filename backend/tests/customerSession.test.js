const test = require("node:test");
const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");
const CustomerSession = require("../models/CustomerSession");
const {
  COOKIE, cookieOptions, SESSION_MS, createSessionGrant, verifySessionGrant,
  createCustomerSession, readCookie, createCustomerAccessToken,
  validCustomerSession
} = require("../utils/customerSessionService");

const secret = "isolated-customer-session-secret";
const user = { _id: "a".repeat(24), role: "customer", passwordChangedAt: null };
const sid = "12345678-1234-1234-1234-123456789abc";

test("one-use enrollment grant is customer-only, purpose-scoped and expires in two minutes", () => {
  const grant = createSessionGrant(user, secret);
  const decoded = verifySessionGrant(grant, secret);
  assert.equal(decoded.exp - decoded.iat, 120);
  assert.equal(decoded.role, undefined);
  assert.notEqual(decoded.jti, verifySessionGrant(createSessionGrant(user, secret), secret).jti);
  assert.throws(() => createSessionGrant({ ...user, role: "admin" }, secret));
  assert.throws(() => verifySessionGrant(jwt.sign({ role: "customer" }, secret), secret));
});

test("session has a 30-day absolute expiry and stores only the hash of the cookie secret", async t => {
  let record;
  t.mock.method(CustomerSession, "create", async value => { record = value; return value; });
  const now = Date.now();
  const result = await createCustomerSession(user, { jti: sid }, now);
  assert.equal(record.expiresAt.getTime(), now + SESSION_MS);
  assert.notEqual(record.secretHash, result.value.split(".")[1]);
  assert.deepEqual(readCookie({ headers: { cookie: COOKIE + "=" + result.value } }),
    { _id: sid, secretHash: record.secretHash });
  assert.equal(readCookie({ headers: { cookie: COOKIE + "=malformed" } }), null);
  assert.equal(cookieOptions.httpOnly, true);
  assert.equal(cookieOptions.secure, true);
  assert.equal(cookieOptions.sameSite, "strict");
});

test("access token is customer-scoped and does not outlive the browser session", () => {
  const now = Date.now();
  const token = createCustomerAccessToken(user, { _id: sid, expiresAt: new Date(now + 5000) }, secret, now);
  const decoded = jwt.verify(token, secret, { algorithms: ["HS256"] });
  assert.equal(decoded.role, "customer");
  assert.equal(decoded.sid, sid);
  assert.equal(decoded.sessionType, "customer-browser");
  assert.equal(decoded.exp - decoded.iat, 5);
  assert.throws(() => createCustomerAccessToken(user, { _id: sid, expiresAt: new Date(now - 1) }, secret, now));
});

test("revocation and password changes are checked for every managed access token", async t => {
  let query;
  t.mock.method(CustomerSession, "exists", async filter => { query = filter; return null; });
  assert.equal(await validCustomerSession(user, sid), false);
  assert.equal(query._id, sid);
  assert.equal(query.userId, user._id);
  assert.equal(query.passwordVersion, 0);
  assert.equal(query.revokedAt, null);
  assert.ok(query.expiresAt.$gt instanceof Date);
  assert.equal(await validCustomerSession({ ...user, passwordChangedAt: new Date(100) }, sid), false);
  assert.equal(query.passwordVersion, 100);
  assert.equal(await validCustomerSession(user, undefined), false);
});
