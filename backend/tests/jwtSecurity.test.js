const test = require("node:test");
const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");
const crypto = require("node:crypto");

const secret = crypto.randomBytes(64).toString("hex");

const payload = {
  userId: "507f1f77bcf86cd799439011",
  role: "customer",
};

const verify = token => jwt.verify(token, secret, {
  algorithms: ["HS256"],
});

test("Accept valid HS256 token", () => {
  const token = jwt.sign(payload, secret, {
    algorithm: "HS256",
    expiresIn: "10m",
  });

  assert.equal(verify(token).role, "customer");
});

test("Reject expired token", () => {
  const token = jwt.sign(payload, secret, {
    expiresIn: -10,
  });

  assert.throws(() => verify(token));
});

test("Reject incorrect signing secret", () => {
  const token = jwt.sign(
    payload,
    crypto.randomBytes(64).toString("hex"),
    { expiresIn: "10m" }
  );

  assert.throws(() => verify(token));
});

test("Reject unauthorized JWT algorithm", () => {
  const token = jwt.sign(payload, secret, {
    algorithm: "HS512",
    expiresIn: "10m",
  });

  assert.throws(() => verify(token));
});

test("Reject unsigned token", () => {
  const token = jwt.sign(payload, "", {
    algorithm: "none",
  });

  assert.throws(() => verify(token));
});

test("Reject modified token payload", () => {
  const token = jwt.sign(payload, secret, {
    expiresIn: "10m",
  });

  const parts = token.split(".");

  parts[1] = Buffer.from(JSON.stringify({
    ...payload,
    role: "superadmin",
  })).toString("base64url");

  assert.throws(() => verify(parts.join(".")));
});

test("Reject malformed token", () => {
  assert.throws(() => verify("invalid-token"));
});

test("Reject token before activation time", () => {
  const token = jwt.sign(payload, secret, {
    notBefore: "5m",
    expiresIn: "10m",
  });

  assert.throws(() => verify(token));
});
