const crypto = require("node:crypto");
const jwt = require("jsonwebtoken");
const CustomerSession = require("../models/CustomerSession");

const SESSION_MS = 30 * 86400000;
const ACCESS_SECONDS = 86400;
const COOKIE = "__Secure-organigoCustomerSession";
const COOKIE_PATH = "/api/auth/customer-session";
const cookieOptions = {
  httpOnly: true, secure: true, sameSite: "strict", path: COOKIE_PATH
};

const passwordVersion = user => user.passwordChangedAt
  ? new Date(user.passwordChangedAt).getTime() : 0;
const hashSecret = value => crypto.createHash("sha256").update(value).digest("hex");

function createSessionGrant(user, secret) {
  if (user.role !== "customer") throw new Error("Customer only");
  return jwt.sign({
    userId: String(user._id),
    purpose: "customer-session-enrollment",
    pwdVersion: passwordVersion(user)
  }, secret, { algorithm: "HS256", expiresIn: "2m", jwtid: crypto.randomUUID() });
}

function verifySessionGrant(grant, secret) {
  const decoded = jwt.verify(grant, secret, { algorithms: ["HS256"] });
  if (decoded.purpose !== "customer-session-enrollment" ||
      typeof decoded.jti !== "string" ||
      !/^[a-f0-9-]{36}$/.test(decoded.jti) ||
      !/^[a-f0-9]{24}$/i.test(decoded.userId)) {
    throw new jwt.JsonWebTokenError("Invalid customer enrollment");
  }
  return decoded;
}

function readCookie(req) {
  const pairs = (req.headers.cookie || "").split(";")
    .map(part => part.trim()).filter(part => part.startsWith(COOKIE + "="));
  if (pairs.length !== 1) return null;
  const value = pairs[0].slice(COOKIE.length + 1);
  const match = /^([a-f0-9-]{36})\.([a-f0-9]{64})$/.exec(value);
  return match ? { _id: match[1], secretHash: hashSecret(match[2]) } : null;
}

async function createCustomerSession(user, grant, now = Date.now()) {
  const secret = crypto.randomBytes(32).toString("hex");
  const session = await CustomerSession.create({
    _id: grant.jti, userId: user._id, secretHash: hashSecret(secret),
    passwordVersion: passwordVersion(user), expiresAt: new Date(now + SESSION_MS)
  });
  return { session, value: session._id + "." + secret };
}

function createCustomerAccessToken(user, session, secret, now = Date.now()) {
  const remaining = Math.floor((new Date(session.expiresAt).getTime() - now) / 1000);
  if (remaining < 1) throw new jwt.TokenExpiredError("Customer session expired", session.expiresAt);
  return jwt.sign({
    userId: String(user._id), role: "customer", sid: session._id, sessionType: "customer-browser"
  }, secret, { algorithm: "HS256", expiresIn: Math.min(ACCESS_SECONDS, remaining) });
}

async function validCustomerSession(user, sid) {
  if (typeof sid !== "string" || !/^[a-f0-9-]{36}$/.test(sid)) return false;
  return Boolean(await CustomerSession.exists({
    _id: sid, userId: user._id, passwordVersion: passwordVersion(user),
    revokedAt: null, expiresAt: { $gt: new Date() }
  }));
}

module.exports = {
  COOKIE, cookieOptions, SESSION_MS, passwordVersion, createSessionGrant,
  verifySessionGrant, readCookie, createCustomerSession,
  createCustomerAccessToken, validCustomerSession
};
