const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const bcrypt = require("bcryptjs");
process.env.JWT_SECRET = crypto.randomBytes(32).toString("hex");
process.env.OTP_DEV_MODE = "true";
const User = require("../models/User");
const AdminSession = require("../models/AdminSession");
const SecurityAudit = require("../models/SecurityAudit");
const totp = require("../config/adminTotp");
const router = require("../routes/Auth");

async function post(path, body) {
  const route = router.stack.find(r => r.route?.path === "/" + path).route;
  const res = {
    code: 200,
    status(n) { this.code = n; return this; },
    json(data) { this.data = data; return this; }
  };
  await route.stack.at(-1).handle({body},res);
  return res;
}

test("Admin and superadmin require an enrolled authenticator even with customer dev OTP on", async t => {
  t.mock.method(AdminSession, "create", async data => data);

  const auditEvents = [];

  t.mock.method(SecurityAudit, "create", async data => {
    await new SecurityAudit(data).validate();
    auditEvents.push(data);
    return data;
  });
  const phone = "9876543210";
  const password = crypto.randomBytes(16).toString("hex");
  const user = { _id:"507f1f77bcf86cd799439011", phone, isActive:true, password:await bcrypt.hash(password,4) };
  t.mock.method(User,"findOne",()=>({select:async()=>user}));
  t.mock.method(User,"updateOne",async (filter, update) => {
    assert.equal(filter.adminTotp,user.adminTotp);
    if (update.$set) {
      if (user.adminTotpCounter >= filter.$or[0].adminTotpCounter.$lt) return {modifiedCount:0};
      Object.assign(user, update.$set);
    } else {
      if (user.adminChallenge !== filter.adminChallenge) return {modifiedCount:0};
      delete user.adminChallenge;
    }
    return {modifiedCount:1};
  });
  // RFC 6238 SHA-1 test vector, truncated to six digits.
  t.mock.method(Date,"now",()=>59000);
  for (const role of ["admin","superadmin"]) {
    user.role = role;
    delete user.adminTotp;
    delete user.adminTotpCounter;
    const portal = role === "superadmin" ? "super-admin" : "operations";
    const wrongPortal = role === "superadmin" ? "operations" : "super-admin";
    const body = {phone,portal,otp:"287082"};
    for (const path of ["request-admin-login-otp","verify-admin-login-otp","request-admin-reset-otp","admin-reset-password"]) {
      assert.equal((await post(path,body)).code,403);
    }
    user.adminTotp = totp.seal("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ",phone);
    assert.equal((await post("request-admin-login-otp",{phone})).code,400);
    assert.equal((await post("request-admin-login-otp",{...body,portal:wrongPortal})).code,404);
    assert.equal((await post("verify-admin-login-otp",{...body,portal:wrongPortal})).code,404);
    const start = await post("request-admin-login-otp",body);
    assert.equal(start.data.authenticator,true);
    assert.equal(start.data.devOtp,undefined);
    assert.equal((await post("verify-admin-login-otp",{phone,portal,otp:"000000"})).code,400);
    const verified = await post("verify-admin-login-otp",body);
    assert.ok(verified.data.verificationToken);
    assert.equal((await post("verify-admin-login-otp",body)).code,400);
    const login = {phone,portal,password,verificationToken:verified.data.verificationToken};
    assert.equal((await post("admin-login",{...login,password:"wrong"})).code,401);
    assert.equal((await post("admin-login",{...login,portal:wrongPortal})).code,401);
    assert.ok((await post("admin-login",login)).data.token);
    assert.equal((await post("admin-login",login)).code,401);
  }

  assert.deepEqual(
    auditEvents.map(entry => entry.event),
    [
      "AUTHENTICATOR_FAILED",
      "AUTHENTICATOR_FAILED",
      "LOGIN_FAILED",
      "LOGIN_SUCCESS",
      "LOGIN_FAILED"
    ]
  );

  assert.ok(auditEvents.every(
    entry => entry.actorRole === "superadmin"
  ));

  assert.ok(auditEvents.every(
    entry => entry.actorId === user._id
  ));

  assert.equal(
    auditEvents.filter(
      entry => entry.event === "LOGIN_SUCCESS"
    ).length,
    1
  );
});
