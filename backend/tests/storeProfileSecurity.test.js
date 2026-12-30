const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const express = require("express");

process.env.JWT_SECRET =
  crypto.randomBytes(32).toString("hex");

const User = require("../models/User");
const Branch = require("../models/Branch");
const AdminSession = require("../models/AdminSession");

const {
  createLoginToken
} = require("../utils/loginToken");

const router = require("../routes/storeAdmins");

const ownerId = "507f1f77bcf86cd799439011";
const sid = "a".repeat(64);

async function setup(t, options = {}) {
  const user = {
    _id: ownerId,
    role: options.role || "superadmin",
    isActive: options.active !== false
  };

  t.mock.method(User, "findById", () => ({
    select: async () => user
  }));

  t.mock.method(AdminSession, "updateOne", async () => ({
    matchedCount: options.revoked ? 0 : 1
  }));


  const storeId = "507f1f77bcf86cd799439012";


  function query(result) {
    return {
      select() { return this; },
      maxTimeMS() { return this; },
      async lean() { return result; }
    };
  }

  const database = t.mock.method(
    Branch,
    "findOneAndUpdate",
    (filter, operation) => {
      assert.equal(filter._id, storeId);

      if (options.databaseFailure) {
        throw new Error("Simulated database failure");
      }

      if (options.noMatch) return query(null);

      return query({
        _id: storeId,
        updatedAt: operation.$set.updatedAt
      });
    }
  );

  t.mock.method(
    Branch,
    "findById",
    () => query(options.existing || null)
  );

  const SecurityAudit = require("../models/SecurityAudit");

  const audit = t.mock.method(
    SecurityAudit,
    "create",
    async entry => {
      assert.equal(entry.actorId, ownerId);
      assert.equal(entry.actorRole, "superadmin");
      assert.equal(entry.event, "STORE_PROFILE_UPDATED");
      assert.equal(entry.targetId, storeId);
      assert.equal(entry.outcome, "SUCCESS");
      assert.equal(entry.userAgent, "ORGANIGO-Test");
      assert.ok(entry.ipAddress);

      if (options.auditFailure) {
        throw new Error("Audit unavailable");
      }

      return entry;
    }
  );

  const app = express();
  app.use(express.json());

  app.use("/api/store-admins", router);

  const server = await new Promise(resolve => {
    const instance = app.listen(
      0,
      "127.0.0.1",
      () => resolve(instance)
    );
  });

  t.after(async () => {
    await new Promise(resolve => {
      server.close(resolve);
    });
  });

  const base =
    "http://127.0.0.1:" +
    server.address().port +
    "/api/store-admins/stores/";

  async function request(query = storeId, mode = "valid", fields = {}) {
    const token = createLoginToken(
      user,
      process.env.JWT_SECRET,
      sid,
      user.role === "superadmin" ? "super-admin" :
      user.role === "admin" ? "operations" : undefined
    );

    const headers = {};

    if (mode === "valid") {
      headers.Authorization = "Bearer " + token;
    }

    if (mode === "invalid") {
      headers.Authorization = "Bearer invalid-token";
    }

    headers["Content-Type"] = "application/json";
    headers["User-Agent"] = "ORGANIGO-Test";

    return fetch(base + query + "/profile", {
      method: "PATCH",
      headers,
      body: JSON.stringify({
        branchName: "Test Store",
        expectedUpdatedAt: "2026-12-22T06:00:00.000Z",
        ...fields
      })
    });
  }

  return { request, database, audit };
}



test("Super Admin can update profile with audit", async t => {
  const { request, database, audit } = await setup(t);

  const response = await request();
  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.success, true);
  assert.equal(data.auditRecorded, true);
  assert.equal(database.mock.callCount(), 1);
  assert.equal(audit.mock.callCount(), 1);
  assert.equal(response.headers.get("cache-control"), "no-store");
});

for (const mode of ["none", "invalid"]) {
  test("Unauthorized request rejected: " + mode, async t => {
    const { request, database, audit } = await setup(t);

    const response = await request(undefined, mode);

    assert.equal(response.status, 401);
    assert.equal(database.mock.callCount(), 0);
    assert.equal(audit.mock.callCount(), 0);
  });
}

for (const role of ["customer", "admin", "rider"]) {
  test(role + " cannot update store profile", async t => {
    const { request, database, audit } = await setup(t, { role });

    const response = await request();

    assert.equal(response.status, 403);
    assert.equal(database.mock.callCount(), 0);
    assert.equal(audit.mock.callCount(), 0);
  });
}

test("Revoked session rejected", async t => {
  const { request, database } = await setup(t, {
    revoked: true
  });

  assert.equal((await request()).status, 401);
  assert.equal(database.mock.callCount(), 0);
});

test("Inactive Super Admin rejected", async t => {
  const { request, database } = await setup(t, {
    active: false
  });

  assert.equal((await request()).status, 401);
  assert.equal(database.mock.callCount(), 0);
});

test("Invalid store ID rejected", async t => {
  const { request, database } = await setup(t);

  assert.equal((await request("invalid-id")).status, 400);
  assert.equal(database.mock.callCount(), 0);
});

test("Protected field rejected", async t => {
  const { request, database, audit } = await setup(t);

  const response = await request(undefined, "valid", {
    isActive: false
  });

  assert.equal(response.status, 400);
  assert.equal(database.mock.callCount(), 0);
  assert.equal(audit.mock.callCount(), 0);
});

test("Missing store returns 404", async t => {
  const { request, audit } = await setup(t, {
    noMatch: true
  });

  assert.equal((await request()).status, 404);
  assert.equal(audit.mock.callCount(), 0);
});

test("Stale update returns 409", async t => {
  const { request, audit } = await setup(t, {
    noMatch: true,
    existing: {
      updatedAt: new Date("2026-12-22T07:00:00.000Z"),
      marketplaceEnabled: false
    }
  });

  assert.equal((await request()).status, 409);
  assert.equal(audit.mock.callCount(), 0);
});

test("Published store address update blocked", async t => {
  const { request, audit } = await setup(t, {
    noMatch: true,
    existing: {
      updatedAt: new Date("2026-12-22T06:00:00.000Z"),
      marketplaceEnabled: true
    }
  });

  const response = await request(undefined, "valid", {
    address: { city: "Test City" }
  });

  assert.equal(response.status, 409);
  assert.equal(audit.mock.callCount(), 0);
});

test("Database failure returns safe 503", async t => {
  const { request, audit } = await setup(t, {
    databaseFailure: true
  });

  const response = await request();
  const data = await response.json();

  assert.equal(response.status, 503);
  assert.equal(data.success, false);
  assert.ok(!JSON.stringify(data).includes(
    "Simulated database failure"
  ));
  assert.equal(audit.mock.callCount(), 0);
});

test("Audit failure is reported without hiding successful update", async t => {
  const { request, database, audit } = await setup(t, {
    auditFailure: true
  });

  const response = await request();
  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.success, true);
  assert.equal(data.auditRecorded, false);
  assert.equal(database.mock.callCount(), 1);
  assert.equal(audit.mock.callCount(), 1);
});
