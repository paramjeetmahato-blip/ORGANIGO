const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
process.env.JWT_SECRET = crypto.randomBytes(32).toString("hex");
process.env.TEST_LOGIN_KEY = crypto.randomBytes(32).toString("hex");
process.env.NODE_ENV = "test";
process.env.OTP_DEV_MODE = "true";
const User = require("../models/User");
const OTP = require("../models/SignupOTP");
const router = require("../routes/Auth");
const handler = path => router.stack.find(r => r.route?.path === path).route.stack.at(-1).handle;

test("Developer OTP on normal login stays bound to an active sandbox browser", async t => {
  const phone = "9876543210";
  const device = "a".repeat(64);
  const id = crypto.createHmac("sha256", process.env.TEST_LOGIN_KEY)
    .update("tester-v1:browser:" + phone + ":" + device).digest("hex");
  const user = { phone, role: "customer", isActive: true, testerInvite: id };
  const oldName = User.db.name;
  User.db.name = "organigo_testing";
  t.after(() => { User.db.name = oldName; });
  let active = true;
  t.mock.method(User.db, "collection", () => ({ findOne: async () => active }));
  t.mock.method(User, "findOne", () => ({select: async () => user}));
  const save = t.mock.method(OTP, "findOneAndUpdate", async () => ({}));
  let status;
  const res = {set(){}, status(n){status=n;return this;}, json(data){return data;}};
  const request = device => handler("/request-customer-login-otp")({body:{phone,device}},res);
  const result = await request(device);
  assert.match(result.devOtp, /^\d{6}$/);
  assert.equal(save.mock.calls[0].arguments[0].phone,"sandbox:"+id);
  for (const key of [undefined,"b".repeat(64)]) {
    assert.equal((await request(key)).devOtp,undefined);
    assert.equal(status,403);
  }
  active = false;
  assert.equal((await request(device)).devOtp,undefined);
  active = true;
  user.role = "admin";
  assert.equal((await request(device)).devOtp,undefined);
  user.role = "customer";
  User.db.name = "other";
  assert.equal((await request(device)).devOtp,undefined);
  assert.equal(save.mock.callCount(),1);
});

test("No false SMS confirmation or cooldown for ordinary numbers without a transport", async t => {
  const oldName = User.db.name;
  User.db.name = "organigo_testing";
  t.after(() => { User.db.name = oldName; });
  t.mock.method(User, "findOne", () => ({select: async () => null}));
  const save = t.mock.method(OTP, "findOneAndUpdate", async () => ({}));
  let status;
  const res = {status(n){status=n;return this;},json(data){return data;}};
  const result = await handler("/request-customer-login-otp")({body:{phone:"9876543210"}},res);
  assert.equal(status,503);
  assert.match(result.message,/private test link/);
  assert.equal(result.devOtp,undefined);
  assert.equal(save.mock.callCount(),0);
});

test("public demo OTP isolates each device and ignores supplied phone numbers", async t => {
  const oldName = User.db.name;
  t.after(() => { User.db.name = oldName; });
  const lookups = [];
  t.mock.method(User, "findOne", ({phone}) => {
    lookups.push(phone);
    return {select: async () => null};
  });
  t.mock.method(OTP, "findOneAndUpdate", async () => ({}));
  const res = {set(){}, status(){return this;}, json(data){return data;}};
  const request = device => handler("/demo-customer/:step")({
    params:{step:"request"},body:{device,phone:"9876543210"}
  },res);
  User.db.name = "production";
  assert.equal((await request("a".repeat(64))).devOtp, undefined);
  User.db.name = "organigo_testing";
  assert.equal((await request("invalid")).devOtp, undefined);
  for (const key of ["a","b","a"])
    assert.match((await request(key.repeat(64))).devOtp,/^\d{6}$/);
  assert.equal(lookups.length,3);
  assert.ok(lookups.every(phone => /^01\d{8}$/.test(phone)));
  assert.equal(lookups[0],lookups[2]);
});
