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

const ownerId = "507f1f77bcf86cd799439011";
const otherId = "507f1f77bcf86cd799439012";
const sid = "a".repeat(64);

async function setup(t, role = "superadmin") {
  const user = {
    _id: ownerId,
    role,
    isActive: true
  };

  const captured = {};

  t.mock.method(User, "findById", () => ({
    select: async () => user
  }));

  t.mock.method(AdminSession, "updateOne", async () => ({
    matchedCount: 1
  }));

  t.mock.method(SecurityAudit, "find", filter => {
    captured.filter = filter;

    return {
      select(value) {
        captured.projection = value;
        return this;
      },
      sort(value) {
        captured.sort = value;
        return this;
      },
      skip(value) {
        captured.skip = value;
        return this;
      },
      limit(value) {
        captured.limit = value;
        return this;
      },
      maxTimeMS() {
        return this;
      },
      async lean() {
        return [{
          _id: otherId,
          event: "LOGIN_SUCCESS",
          outcome: "SUCCESS",
          severity: "INFO",
          reasonCode: "",
          ipAddress: "::1",
          userAgent: "Test browser",
          createdAt: new Date("2026-12-22T06:00:00Z"),
          token: "private-token",
          password: "private-password",
          sessionId: "private-session"
        }];
      }
    };
  });

  t.mock.method(SecurityAudit, "countDocuments", filter => {
    captured.countFilter = filter;

    return {
      maxTimeMS: async () => 51
    };
  });

  const app = express();

  app.use("/api/auth", router);

  const server = await new Promise(resolve => {
    const instance = app.listen(0, "127.0.0.1", () => {
      resolve(instance);
    });
  });

  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
  });

  const base = "http://127.0.0.1:" +
    server.address().port +
    "/api/auth/security-audit";

  async function request(query = "", authenticated = true) {
    const token = createLoginToken(
      user,
      process.env.JWT_SECRET,
      sid,
      user.role === "superadmin" ? "super-admin" :
      user.role === "admin" ? "operations" : undefined
    );

    return fetch(base + query, {
      headers: authenticated
        ? { Authorization: "Bearer " + token }
        : {}
    });
  }

  return { request, captured };
}

test("Super Admin can read audit history", async t => {
  const { request } = await setup(t);

  const response = await request();
  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.success, true);
  assert.equal(data.entries.length, 1);
  assert.equal(data.pagination.total, 51);
  assert.equal(response.headers.get("cache-control"), "no-store");
});

test("Unauthenticated access is rejected", async t => {
  const { request, captured } = await setup(t);

  assert.equal((await request("", false)).status, 401);
  assert.equal(captured.filter, undefined);
});

for (const role of ["admin", "customer", "rider"]) {
  test(role + " cannot read security history", async t => {
    const { request, captured } = await setup(t, role);

    assert.equal((await request()).status, 403);
    assert.equal(captured.filter, undefined);
  });
}

test("Audit history is scoped to authenticated owner", async t => {
  const { request, captured } = await setup(t);

  const response = await request("?actorId=" + otherId);

  assert.equal(response.status, 200);
  assert.equal(captured.filter.actorId, ownerId);
  assert.equal(captured.filter.actorRole, "superadmin");
  assert.deepEqual(captured.countFilter, captured.filter);
});

test("Sensitive fields are excluded from response", async t => {
  const { request } = await setup(t);

  const data = await (await request()).json();
  const entry = data.entries[0];

  assert.equal(entry.token, undefined);
  assert.equal(entry.password, undefined);
  assert.equal(entry.sessionId, undefined);
});

test("Pagination and sorting are bounded", async t => {
  const { request, captured } = await setup(t);

  const data = await (
    await request("?page=2&limit=10")
  ).json();

  assert.equal(captured.skip, 10);
  assert.equal(captured.limit, 10);
  assert.deepEqual(captured.sort, {
    createdAt: -1,
    _id: -1
  });

  assert.equal(data.pagination.page, 2);
  assert.equal(data.pagination.totalPages, 6);
});

test("Invalid pagination is rejected", async t => {
  const { request, captured } = await setup(t);

  for (const query of [
    "?page=0",
    "?page=-1",
    "?page=1001",
    "?limit=0",
    "?limit=101",
    "?page=abc",
    "?page=1.5",
    "?page=1&page=2"
  ]) {
    assert.equal((await request(query)).status, 400);
  }

  assert.equal(captured.filter, undefined);
});

test("Valid event filters are applied", async t => {
  const { request, captured } = await setup(t);

  const response = await request(
    "?event=LOGIN_FAILED&severity=WARNING&outcome=FAILURE"
  );

  assert.equal(response.status, 200);
  assert.equal(captured.filter.event, "LOGIN_FAILED");
  assert.equal(captured.filter.severity, "WARNING");
  assert.equal(captured.filter.outcome, "FAILURE");
});

test("Invalid event filters are rejected", async t => {
  const { request, captured } = await setup(t);

  for (const query of [
    "?event=UNKNOWN",
    "?severity=UNKNOWN",
    "?outcome=UNKNOWN",
    "?event=LOGIN_SUCCESS&event=LOGIN_FAILED"
  ]) {
    assert.equal((await request(query)).status, 400);
  }

  assert.equal(captured.filter, undefined);
});

test("Date range includes the entire UTC end date", async t => {
  const { request, captured } = await setup(t);

  const response = await request(
    "?from=2026-12-01&to=2026-12-22"
  );

  assert.equal(response.status, 200);

  assert.equal(
    captured.filter.createdAt.$gte.toISOString(),
    "2026-12-01T00:00:00.000Z"
  );

  assert.equal(
    captured.filter.createdAt.$lt.toISOString(),
    "2026-12-23T00:00:00.000Z"
  );
});

test("Invalid date ranges are rejected", async t => {
  const { request, captured } = await setup(t);

  for (const query of [
    "?from=invalid",
    "?from=2026-02-30",
    "?from=2026-13-01",
    "?from=2026-12-22&to=2026-12-01"
  ]) {
    assert.equal((await request(query)).status, 400);
  }

  assert.equal(captured.filter, undefined);
});

test("Database failure returns 503", async t => {
  const { request } = await setup(t);

  t.mock.method(SecurityAudit, "find", () => {
    throw new Error("Simulated database failure");
  });

  const response = await request();

  assert.equal(response.status, 503);
  assert.equal((await response.json()).success, false);
});
