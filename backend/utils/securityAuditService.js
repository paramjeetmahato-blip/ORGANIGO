const SecurityAudit = require("../models/SecurityAudit");
const mongoose = require("mongoose");

const ALLOWED_ROLES = new Set([
  "superadmin",
  "admin",
  "system",
  "unknown"
]);

const ALLOWED_REASONS = new Set([
  "",
  "INVALID_CREDENTIALS",
  "INVALID_AUTHENTICATOR",
  "ACCOUNT_INACTIVE",
  "ACCOUNT_NOT_FOUND",
  "INVALID_CHALLENGE",
  "SESSION_REVOKED",
  "SESSION_EXPIRED",
  "USER_REQUEST",
  "PASSWORD_UPDATED",
  "PERMISSIONS_UPDATED",
  "SETTINGS_UPDATED",
  "RECOVERY_CODE_USED",
  "NEW_DEVICE"
]);

function safeObjectId(value) {
  if (!value) return null;

  return mongoose.isObjectIdOrHexString(value)
    ? value
    : null;
}

function safeText(value, maxLength) {
  if (typeof value !== "string") return "";

  return value
    // eslint-disable-next-line no-control-regex -- Intentional security control-character validation.
    .replace(/[\x00-\x1F\x7F]/g, "")
    .slice(0, maxLength);
}

async function recordSecurityEvent({
  actorId = null,
  actorRole = "unknown",
  event,
  outcome,
  severity = "INFO",
  reasonCode = "",
  targetId = null
} = {}, req = {}, session = null) {

  try {
    const entry = {
      actorId: safeObjectId(actorId),

      actorRole: ALLOWED_ROLES.has(actorRole)
        ? actorRole
        : "unknown",

      event,
      outcome,
      severity,

      reasonCode: ALLOWED_REASONS.has(reasonCode)
        ? reasonCode
        : "",

      targetId: safeObjectId(targetId),

      ipAddress: safeText(req.ip, 128),

      userAgent: safeText(
        req.headers?.["user-agent"],
        512
      )
    };

    if (session) {
      await SecurityAudit.create([entry], { session });
    } else {
      await SecurityAudit.create(entry);
    }

    return true;

  } catch (error) {
    if (session) throw error;
    console.error("[SECURITY_AUDIT] Event recording failed.");

    return false;
  }
}

module.exports = {
  recordSecurityEvent
};
