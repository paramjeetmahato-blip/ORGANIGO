const express = require("express");
const jwt = require("jsonwebtoken");
const { rateLimit } = require("express-rate-limit");
const User = require("../models/User");
const CustomerSession = require("../models/CustomerSession");
const testerSessionValid = require("../middleware/testerSessionValid");
const {
  COOKIE, cookieOptions, passwordVersion, verifySessionGrant, readCookie,
  createCustomerSession, createCustomerAccessToken
} = require("../utils/customerSessionService");

const router = express.Router();
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 120,
  identifier: "customer-session", standardHeaders: "draft-8", legacyHeaders: false
});

router.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  // Same-origin browser requests use a non-simple header; browserOrigins
  // separately enforces the exact configured Origin. No cross-site forms.
  if (req.method !== "POST" || req.get("X-Organigo-Session") !== "1") {
    return res.status(403).json({ success: false, message: "Invalid session request." });
  }
  next();
}, limiter);

const unavailable = res => res.status(503).json({
  success: false, message: "Session service temporarily unavailable. Please retry."
});
const invalid = res => {
  res.clearCookie(COOKIE, cookieOptions);
  return res.status(401).json({ success: false, code: "CUSTOMER_SESSION_INVALID",
    message: "Please sign in again." });
};

async function customer(id) {
  const user = await User.findById(id).select("_id name phone email role isActive passwordChangedAt +testerInvite");
  return user?.role === "customer" && user.isActive && await testerSessionValid(user) ? user : null;
}
function sendSession(res, user, session) {
  const token = createCustomerAccessToken(user, session, process.env.JWT_SECRET);
  return res.json({ success: true, token, sessionId: session._id,
    user: { id: user._id, name: user.name, phone: user.phone, email: user.email, role: "customer" } });
}

router.post("/start", async (req, res) => {
  let grant;
  try {
    grant = verifySessionGrant(req.body?.grant, process.env.JWT_SECRET);
  } catch {
    // A rejected enrollment must not destroy an existing browser session.
    return res.status(401).json({ success: false, message: "Login confirmation expired." });
  }
  try {
    const user = await customer(grant.userId);
    if (!user || passwordVersion(user) !== grant.pwdVersion) {
      return res.status(401).json({ success: false, message: "Login confirmation invalid." });
    }
    const { session, value } = await createCustomerSession(user, grant);
    const previous = readCookie(req);
    if (previous) await CustomerSession.updateOne(previous, { $set: { revokedAt: new Date() } });
    res.cookie(COOKIE, value, { ...cookieOptions, expires: session.expiresAt });
    return sendSession(res, user, session);
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ success: false, message: "Login confirmation already used." });
    }
    return unavailable(res);
  }
});

router.post("/refresh", async (req, res) => {
  try {
    const credential = readCookie(req);
    if (!credential) return invalid(res);
    const session = await CustomerSession.findOne({
      ...credential, revokedAt: null, expiresAt: { $gt: new Date() }
    });
    if (!session) return invalid(res);
    const user = await customer(session.userId);
    if (!user || passwordVersion(user) !== session.passwordVersion) {
      await CustomerSession.updateOne(credential, { $set: { revokedAt: new Date() } });
      return invalid(res);
    }
    return sendSession(res, user, session);
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) return invalid(res);
    return unavailable(res);
  }
});

router.post("/logout", async (req, res) => {
  try {
    const credential = readCookie(req);
    if (credential && credential._id !== req.body?.sessionId) {
      return res.status(204).end();
    }
    if (credential) await CustomerSession.updateOne(credential, { $set: { revokedAt: new Date() } });
    res.clearCookie(COOKIE, cookieOptions);
    return res.status(204).end();
  } catch {
    return unavailable(res);
  }
});

module.exports = router;
