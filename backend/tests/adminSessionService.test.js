const test = require("node:test");
const assert = require("node:assert/strict");

const AdminSession = require("../models/AdminSession");

const {
  createAdminSession,
  validateAdminSession,
  revokeAdminSession,
  revokeAllAdminSessions
} = require("../utils/adminSessionService");

const userId = "507f1f77bcf86cd799439011";
const sessionId = "a".repeat(64);

test("Super Admin login creates a database session", async t => {
  t.mock.method(AdminSession, "create", async data => {
    assert.equal(data.userId, userId);
    assert.match(data.sessionId, /^[a-f0-9]{64}$/);
    assert.equal(
      data.expiresAt - data.lastActivityAt,
      8 * 60 * 60 * 1000
    );
    return data;
  });

  const id = await createAdminSession({
    _id: userId,
    role: "superadmin",
    isActive: true
  });

  assert.match(id, /^[a-f0-9]{64}$/);
});

test("Normal Admin cannot create Super Admin session", async () => {
  await assert.rejects(createAdminSession({
    _id: userId,
    role: "admin",
    isActive: true
  }));
});

test("Inactive Super Admin cannot create session", async () => {
  await assert.rejects(createAdminSession({
    _id: userId,
    role: "superadmin",
    isActive: false
  }));
});

test("Legacy token without session ID is rejected", async () => {
  assert.equal(
    await validateAdminSession(userId, undefined, "superadmin", "super-admin"),
    false
  );
});

test("Malformed session ID is rejected", async () => {
  assert.equal(
    await validateAdminSession(userId, "invalid", "superadmin", "super-admin"),
    false
  );
});

test("Session validation requires ownership and active timestamps", async t => {
  t.mock.method(AdminSession, "updateOne", async (filter, update, options) => {
    assert.equal(filter.userId, userId);
    assert.equal(filter.sessionId, sessionId);
    assert.equal(filter.role, "superadmin");
    assert.equal(filter.portal, "super-admin");
    assert.equal(filter.revokedAt, null);
    assert.deepEqual(filter.$expr.$and, [
      { $gt: ["$expiresAt", "$$NOW"] },
      { $lte: ["$lastActivityAt", "$$NOW"] },
      {
        $gt: [
          "$lastActivityAt",
          { $subtract: ["$$NOW", 15 * 60 * 1000] }
        ]
      }
    ]);

    assert.deepEqual(update, [
      {
        $set: {
          lastActivityAt: {
            $max: ["$lastActivityAt", "$$NOW"]
          }
        }
      }
    ]);

    assert.equal(options.updatePipeline, true);
    return { matchedCount: 1 };
  });

  assert.equal(
    await validateAdminSession(userId, sessionId, "superadmin", "super-admin"),
    true
  );
});

test("Session not matching security conditions is rejected", async t => {
  t.mock.method(AdminSession, "updateOne", async () => ({
    matchedCount: 0
  }));

  assert.equal(
    await validateAdminSession(userId, sessionId, "superadmin", "super-admin"),
    false
  );
});

test("Database failure does not grant access", async t => {
  t.mock.method(AdminSession, "updateOne", async () => {
    throw new Error("Database unavailable");
  });

  await assert.rejects(
    validateAdminSession(userId, sessionId, "superadmin", "super-admin")
  );
});

test("Single session revocation is scoped to its owner", async t => {
  t.mock.method(AdminSession, "updateOne", async (filter, update) => {
    assert.equal(filter.userId, userId);
    assert.equal(filter.sessionId, sessionId);
    assert.equal(filter.revokedAt, null);
    assert.ok(update.$set.revokedAt instanceof Date);
    return { modifiedCount: 1 };
  });

  assert.equal(
    await revokeAdminSession(userId, sessionId),
    true
  );
});

test("Revoke all sessions is scoped to the account", async t => {
  t.mock.method(AdminSession, "updateMany", async (filter, update) => {
    assert.equal(filter.userId, userId);
    assert.equal(filter.revokedAt, null);
    assert.ok(update.$set.revokedAt instanceof Date);
    return { modifiedCount: 3 };
  });

  assert.equal(await revokeAllAdminSessions(userId), 3);
});


test("Operations Admin creates an isolated session", async t => {
  t.mock.method(AdminSession, "create", async data => {
    assert.equal(data.role, "admin");
    assert.equal(data.portal, "operations");
    return data;
  });

  const id = await createAdminSession({
    _id: userId,
    role: "admin",
    isActive: true
  }, {}, "operations");

  assert.match(id, /^[a-f0-9]{64}$/);
});

test("Invalid portal role combination is rejected", async () => {
  assert.equal(
    await validateAdminSession(userId, sessionId, "admin", "super-admin"),
    false
  );
});

test("Operations session validation is portal scoped", async t => {
  t.mock.method(AdminSession, "updateOne", async filter => {
    assert.equal(filter.userId, userId);
    assert.equal(filter.sessionId, sessionId);
    assert.equal(filter.role, "admin");
    assert.equal(filter.portal, "operations");
    return { matchedCount: 1 };
  });

  assert.equal(
    await validateAdminSession(userId, sessionId, "admin", "operations"),
    true
  );
});
