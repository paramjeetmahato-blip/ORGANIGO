const crypto = require("node:crypto");

const MAX_SESSION_MS = 8 * 60 * 60 * 1000;
const IDLE_TIMEOUT_MS = 15 * 60 * 1000;

function generateSessionId() {
  return crypto.randomBytes(32).toString("hex");
}

function createSessionWindow(now = Date.now()) {
  return {
    lastActivityAt: new Date(now),
    expiresAt: new Date(now + MAX_SESSION_MS)
  };
}

function isSessionActive(session, now = Date.now()) {
  if (!session || session.revokedAt) return false;

  const expiry = new Date(session.expiresAt).getTime();
  const activity = new Date(session.lastActivityAt).getTime();

  if (!Number.isFinite(expiry) ||
      !Number.isFinite(activity)) return false;

  return expiry > now &&
    activity <= now &&
    now - activity < IDLE_TIMEOUT_MS;
}

module.exports = {
  MAX_SESSION_MS,
  IDLE_TIMEOUT_MS,
  generateSessionId,
  createSessionWindow,
  isSessionActive
};
