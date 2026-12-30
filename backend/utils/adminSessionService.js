const AdminSession = require("../models/AdminSession");
const { matchesPortal } = require("./adminPortalPolicy");

const {
  generateSessionId,
  createSessionWindow,
  IDLE_TIMEOUT_MS
} = require("./adminSessionPolicy");

async function createAdminSession(user, req = {}, portal = "super-admin") {
  if (!matchesPortal(portal, user.role) || !user.isActive) {
    throw new Error("Authorized admin portal required.");
  }

  const sessionId = generateSessionId();

  await AdminSession.create({
    userId: user._id,
    role: user.role,
    portal,
    sessionId,
    ...createSessionWindow(),
    userAgent: String(
      req.headers?.["user-agent"] || ""
    ).slice(0, 512),
    ipAddress: String(req.ip || "").slice(0, 128)
  });

  return sessionId;
}

async function validateAdminSession(userId, sessionId, role, portal) {
  if (!matchesPortal(portal, role)) return false;
  if (
    typeof sessionId !== "string" ||
    !/^[a-f0-9]{64}$/.test(sessionId)
  ) {
    return false;
  }

  // Validate and update using MongoDB server time.
  const result = await AdminSession.updateOne({
    userId,
    sessionId,
    role,
    portal,
    revokedAt: null,
    $expr: {
      $and: [
        { $gt: ["$expiresAt", "$$NOW"] },
        { $lte: ["$lastActivityAt", "$$NOW"] },
        {
          $gt: [
            "$lastActivityAt",
            { $subtract: ["$$NOW", IDLE_TIMEOUT_MS] }
          ]
        }
      ]
    }
  }, [
    {
      $set: {
        lastActivityAt: {
          $max: ["$lastActivityAt", "$$NOW"]
        }
      }
    }
  ], {
    updatePipeline: true
  });

  return result.matchedCount === 1;
}

async function revokeAdminSession(userId, sessionId) {
  if (
    typeof sessionId !== "string" ||
    !/^[a-f0-9]{64}$/.test(sessionId)
  ) {
    return false;
  }

  const result = await AdminSession.updateOne({
    userId,
    sessionId,
    revokedAt: null
  }, {
    $set: { revokedAt: new Date() }
  });

  return result.modifiedCount === 1;
}

async function revokeAllAdminSessions(userId) {
  const result = await AdminSession.updateMany({
    userId,
    revokedAt: null
  }, {
    $set: { revokedAt: new Date() }
  });

  return result.modifiedCount;
}

module.exports = {
  createAdminSession,
  validateAdminSession,
  revokeAdminSession,
  revokeAllAdminSessions
};
