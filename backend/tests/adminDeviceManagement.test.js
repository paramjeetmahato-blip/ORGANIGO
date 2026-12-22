const test = require("node:test");
const assert = require("node:assert/strict");

process.env.JWT_SECRET ||= require("crypto")
  .randomBytes(32).toString("hex");

const router = require("../routes/Auth");
const AdminSession = require("../models/AdminSession");
const SecurityAudit = require("../models/SecurityAudit");

const ownerId = "507f1f77bcf86cd799439011";
const deviceId = "507f1f77bcf86cd799439012";
const currentSid = "a".repeat(64);

function handler(path, method) {
  const layer = router.stack.find(item =>
    item.route?.path === path &&
    item.route.methods[method]
  );

  assert.ok(layer, "Route must exist");

  return layer.route.stack.at(-1).handle;
}

async function request(path, method, params = {}) {
  const req = {
    params,
    user: {
      userId: ownerId,
      role: "superadmin",
      sessionId: currentSid
    }
  };

  const result = {
    status: 200,
    headers: {}
  };

  const res = {
    set(key, value) {
      result.headers[key] = value;
      return this;
    },
    status(code) {
      result.status = code;
      return this;
    },
    json(body) {
      result.body = body;
      return this;
    }
  };

  await handler(path, method)(req, res);

  return result;
}

test("Device list is scoped to the current owner", async t => {
  t.mock.method(AdminSession, "find", filter => {
    assert.equal(filter.userId, ownerId);
    assert.equal(filter.revokedAt, null);
    assert.ok(filter.$expr.$and);

    const query = {
      select() { return this; },
      sort() { return this; },
      limit(value) {
        assert.equal(value, 100);
        return this;
      },
      async lean() {
        return [{
          _id: deviceId,
          sessionId: currentSid,
          userAgent: "Test browser"
        }];
      }
    };

    return query;
  });

  const result = await request(
    "/admin-sessions", "get"
  );

  assert.equal(result.status, 200);
  assert.equal(result.headers["Cache-Control"], "no-store");
  assert.equal(result.body.sessions[0].current, true);
  assert.equal(result.body.sessions[0].id, deviceId);
  assert.equal(
    Object.hasOwn(result.body.sessions[0], "sessionId"),
    false
  );
  assert.equal(
    Object.hasOwn(result.body.sessions[0], "token"),
    false
  );
});

test("Device list database failure returns 503", async t => {
  t.mock.method(AdminSession, "find", () => {
    throw new Error("Simulated database failure");
  });

  const result = await request(
    "/admin-sessions", "get"
  );

  assert.equal(result.status, 503);
});

test("Invalid device identifier is rejected", async t => {
  t.mock.method(AdminSession, "updateOne", () => {
    assert.fail("Invalid ID must not reach database");
  });

  const result = await request(
    "/admin-sessions/:id", "delete",
    { id: "invalid-id" }
  );

  assert.equal(result.status, 400);
});

test("Device revocation requires ownership and excludes current session", async t => {
  const auditEvents = [];

  t.mock.method(SecurityAudit, "create", async data => {
    await new SecurityAudit(data).validate();
    auditEvents.push(data);
    return data;
  });
  t.mock.method(AdminSession, "updateOne", async (filter, update) => {
    assert.equal(filter._id, deviceId);
    assert.equal(filter.userId, ownerId);
    assert.equal(filter.sessionId.$ne, currentSid);
    assert.equal(filter.revokedAt, null);
    assert.ok(update.$set.revokedAt instanceof Date);

    return { modifiedCount: 1 };
  });

  const result = await request(
    "/admin-sessions/:id", "delete",
    { id: deviceId }
  );

  assert.equal(result.status, 200);
  assert.equal(result.body.success, true);
  assert.equal(auditEvents.length, 1);
  assert.equal(auditEvents[0].event, "DEVICE_REVOKED");
  assert.equal(auditEvents[0].severity, "WARNING");
  assert.equal(auditEvents[0].actorId, ownerId);
  assert.equal(auditEvents[0].targetId, deviceId);
});

test("Unavailable or unauthorized device returns 404", async t => {
  t.mock.method(AdminSession, "updateOne", async () => ({
    modifiedCount: 0
  }));

  const result = await request(
    "/admin-sessions/:id", "delete",
    { id: deviceId }
  );

  assert.equal(result.status, 404);
});

test("Device revocation database failure returns 503", async t => {
  t.mock.method(AdminSession, "updateOne", async () => {
    throw new Error("Simulated database failure");
  });

  const result = await request(
    "/admin-sessions/:id", "delete",
    { id: deviceId }
  );

  assert.equal(result.status, 503);
});
