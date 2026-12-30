const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const express = require("express");

process.env.JWT_SECRET = crypto.randomBytes(32).toString("hex");

const User = require("../models/User");
const AdminSession = require("../models/AdminSession");
const SecurityAudit = require("../models/SecurityAudit");
const { createLoginToken } = require("../utils/loginToken");
const router = require("../routes/Auth");

const userId = "507f1f77bcf86cd799439011";
const sid = "a".repeat(64);
const secondSid = "b".repeat(64);

async function setup(t, role = "superadmin") {
  const auditEvents = [];

  t.mock.method(SecurityAudit, "create", async data => {
    await new SecurityAudit(data).validate();
    auditEvents.push(data);
    return data;
  });
  const user = {
    _id: userId,
    role,
    isActive: true,
    name: "Test User"
  };

  const sessions = new Set([sid, secondSid]);

  t.mock.method(User, "findById", () => ({
    select: async () => user
  }));

  t.mock.method(AdminSession, "updateOne", async (filter, update) => {
    assert.equal(String(filter.userId), userId);

    if (update.$set?.revokedAt) {
      return {
        modifiedCount: sessions.delete(filter.sessionId) ? 1 : 0
      };
    }

    return {
      matchedCount: sessions.has(filter.sessionId) ? 1 : 0
    };
  });

  t.mock.method(AdminSession, "updateMany", async filter => {
    assert.equal(String(filter.userId), userId);
    const count = sessions.size;
    sessions.clear();
    return { modifiedCount: count };
  });

  const app = express();
  app.use(express.json());
  app.use("/api/auth", router);

  const server = await new Promise(resolve => {
    const instance = app.listen(0, "127.0.0.1", () => {
      resolve(instance);
    });
  });

  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
  });

  const base = "http://127.0.0.1:" + server.address().port;

  async function request(path = "", method = "GET", session = sid, authenticated = true) {
    const token = createLoginToken(
      user,
      process.env.JWT_SECRET,
      session,
      role === "superadmin" ? "super-admin" : "operations"
    );

    return fetch(base + "/api/auth/admin-session" + path, {
      method,
      headers: authenticated
        ? { Authorization: "Bearer " + token }
        : {}
    });
  }

  return { request, sessions, auditEvents };
}

test("Session endpoint accepts valid Super Admin", async t => {
  const { request } = await setup(t);
  const response = await request();

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal((await response.json()).active, true);
});

test("Session endpoint rejects unauthenticated access", async t => {
  const { request } = await setup(t);
  const response = await request("", "GET", sid, false);

  assert.equal(response.status, 401);
});


test("Operations Admin can verify its own session", async t => {
  const { request } = await setup(t, "admin");
  assert.equal((await request()).status, 200);
});

test("Operations Admin cannot use owner logout-all endpoint", async t => {
  const { request } = await setup(t, "admin");
  assert.equal(
    (await request("/logout-all", "POST")).status, 403
  );
});

test("Operations Admin logout revokes its session", async t => {
  const { request, sessions } = await setup(t, "admin");

  assert.equal(
    (await request("/logout", "POST")).status, 200
  );

  assert.equal(sessions.has(sid), false);
  assert.equal(sessions.has(secondSid), true);
  assert.equal((await request()).status, 401);
});


test("Logout revokes current session only", async t => {
  const { request, sessions, auditEvents } = await setup(t);

  const response = await request("/logout", "POST");

  assert.equal(response.status, 200);
  assert.equal(sessions.has(sid), false);
  assert.equal(auditEvents.length, 1);
  assert.equal(auditEvents[0].event, "LOGOUT");
  assert.equal(auditEvents[0].actorId, userId);
  assert.equal(sessions.has(secondSid), true);

  assert.equal((await request()).status, 401);
  assert.equal((await request("", "GET", secondSid)).status, 200);
});

test("Logout all revokes every session for the account", async t => {
  const { request, sessions, auditEvents } = await setup(t);

  const response = await request("/logout-all", "POST");

  assert.equal(response.status, 200);
  assert.equal((await response.json()).revoked, 2);
  assert.equal(sessions.size, 0);
  assert.equal(auditEvents.length, 1);
  assert.equal(auditEvents[0].event, "LOGOUT_ALL");
  assert.equal(auditEvents[0].severity, "CRITICAL");

  assert.equal((await request()).status, 401);
  assert.equal((await request("", "GET", secondSid)).status, 401);
});

test("Logout database failure returns service unavailable", async t => {
  const { request } = await setup(t);

  t.mock.method(AdminSession, "updateOne", async (filter, update) => {
    if (update.$set?.revokedAt) {
      throw new Error("Simulated revocation failure");
    }

    return { matchedCount: 1 };
  });

  const response = await request("/logout", "POST");
  assert.equal(response.status, 503);
});
