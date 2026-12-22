const test = require("node:test");
const assert = require("node:assert/strict");

const SecurityAudit = require("../models/SecurityAudit");

const {
  recordSecurityEvent
} = require("../utils/securityAuditService");

const actorId = "507f1f77bcf86cd799439011";

const event = {
  actorId,
  actorRole: "superadmin",
  event: "LOGIN_SUCCESS",
  outcome: "SUCCESS"
};

test("Valid security event is recorded", async t => {
  let saved;

  t.mock.method(SecurityAudit, "create", async data => {
    await new SecurityAudit(data).validate();
    saved = data;
    return data;
  });

  const result = await recordSecurityEvent(event, {
    ip: "::1",
    headers: {
      "user-agent": "Test browser"
    }
  });

  assert.equal(result, true);
  assert.equal(saved.actorId, actorId);
  assert.equal(saved.actorRole, "superadmin");
  assert.equal(saved.event, "LOGIN_SUCCESS");
  assert.equal(saved.ipAddress, "::1");
});

test("Sensitive request fields are never copied", async t => {
  let saved;

  t.mock.method(SecurityAudit, "create", async data => {
    saved = data;
    return data;
  });

  await recordSecurityEvent({
    ...event,
    password: "secret-password",
    otp: "123456",
    token: "secret-token",
    adminTotp: "secret-authenticator"
  }, {
    body: {
      password: "another-secret"
    },
    headers: {
      authorization: "Bearer secret-token",
      cookie: "secret-cookie"
    }
  });

  const serialized = JSON.stringify(saved);

  for (const secret of [
    "secret-password",
    "123456",
    "secret-token",
    "secret-authenticator",
    "another-secret",
    "secret-cookie"
  ]) {
    assert.equal(serialized.includes(secret), false);
  }
});

test("Invalid identifiers are discarded", async t => {
  t.mock.method(SecurityAudit, "create", async data => {
    assert.equal(data.actorId, null);
    assert.equal(data.targetId, null);
    return data;
  });

  assert.equal(await recordSecurityEvent({
    ...event,
    actorId: "invalid",
    targetId: "invalid"
  }), true);
});

test("Unknown role and reason are sanitized", async t => {
  t.mock.method(SecurityAudit, "create", async data => {
    assert.equal(data.actorRole, "unknown");
    assert.equal(data.reasonCode, "");
    return data;
  });

  assert.equal(await recordSecurityEvent({
    ...event,
    actorRole: "invalid-role",
    reasonCode: "unapproved-sensitive-text"
  }), true);
});

test("Browser metadata length is restricted", async t => {
  t.mock.method(SecurityAudit, "create", async data => {
    assert.equal(data.ipAddress.length, 128);
    assert.equal(data.userAgent.length, 512);
    return data;
  });

  assert.equal(await recordSecurityEvent(event, {
    ip: "a".repeat(300),
    headers: {
      "user-agent": "b".repeat(1000)
    }
  }), true);
});

test("Control characters are removed", async t => {
  t.mock.method(SecurityAudit, "create", async data => {
    assert.equal(data.userAgent, "BrowserTest");
    return data;
  });

  assert.equal(await recordSecurityEvent(event, {
    headers: {
      "user-agent": "Browser\n\r\tTest"
    }
  }), true);
});

test("Invalid event type fails schema validation", async t => {
  t.mock.method(SecurityAudit, "create", async data => {
    await new SecurityAudit(data).validate();
  });

  assert.equal(await recordSecurityEvent({
    ...event,
    event: "INVALID_EVENT"
  }), false);
});

test("Database failure returns false without crashing", async t => {
  t.mock.method(SecurityAudit, "create", async () => {
    throw new Error("Simulated database failure");
  });

  assert.equal(
    await recordSecurityEvent(event),
    false
  );
});
