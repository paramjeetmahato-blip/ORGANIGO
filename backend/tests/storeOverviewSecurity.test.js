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

  const database = t.mock.method(
    Branch,
    "find",
    () => {
      if (options.databaseFailure) {
        throw new Error("Simulated database failure");
      }

      return {
        select() { return this; },
        populate() { return this; },
        sort() { return this; },
        skip() { return this; },
        limit() { return this; },
        maxTimeMS() { return this; },

        async lean() {
          return [
            {
              branchName: "Test Own Store",
              branchType: "OWN",
              isActive: true
            },
            {
              branchName: "Test Partner Store",
              branchType: "PARTNER",
              isActive: false
            }
          ];
        }
      };
    }
  );

  t.mock.method(Branch, "countDocuments", () => ({
    maxTimeMS: async () => 2
  }));

  t.mock.method(Branch, "aggregate", () => ({
    option: async () => [
      {
        _id: { type: "OWN", active: true },
        count: 1
      },
      {
        _id: { type: "PARTNER", active: false },
        count: 1
      }
    ]
  }));

  const app = express();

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
    "/api/store-admins/overview";

  async function request(query = "", mode = "valid") {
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

    return fetch(base + query, { headers });
  }

  return { request, database };
}

test("Super Admin can access all stores", async t => {
  const { request } = await setup(t);

  const response = await request();
  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.success, true);
  assert.equal(data.stores.length, 2);
  assert.equal(data.statistics.inactive, 1);
});

test("Unauthenticated request rejected", async t => {
  const { request, database } = await setup(t);

  const response = await request("", "none");

  assert.equal(response.status, 401);
  assert.equal(database.mock.callCount(), 0);
});

test("Invalid JWT rejected", async t => {
  const { request, database } = await setup(t);

  const response = await request("", "invalid");

  assert.equal(response.status, 401);
  assert.equal(database.mock.callCount(), 0);
});

for (const role of ["customer", "admin", "rider"]) {
  test(role + " cannot access overview", async t => {
    const { request, database } = await setup(t, {
      role
    });

    const response = await request();

    assert.equal(response.status, 403);
    assert.equal(database.mock.callCount(), 0);
  });
}

test("Revoked Super Admin session rejected", async t => {
  const { request, database } = await setup(t, {
    revoked: true
  });

  const response = await request();

  assert.equal(response.status, 401);
  assert.equal(database.mock.callCount(), 0);
});

test("Inactive Super Admin rejected", async t => {
  const { request, database } = await setup(t, {
    active: false
  });

  const response = await request();

  assert.equal(response.status, 401);
  assert.equal(database.mock.callCount(), 0);
});

test("Invalid pagination rejected", async t => {
  const { request, database } = await setup(t);

  const response = await request("?limit=101");

  assert.equal(response.status, 400);
  assert.equal(database.mock.callCount(), 0);
});

test("Invalid store type rejected", async t => {
  const { request, database } = await setup(t);

  const response = await request("?type=INVALID");

  assert.equal(response.status, 400);
  assert.equal(database.mock.callCount(), 0);
});

test("Database failure returns 503", async t => {
  const { request } = await setup(t, {
    databaseFailure: true
  });

  const response = await request();
  const data = await response.json();

  assert.equal(response.status, 503);
  assert.equal(data.success, false);

  assert.ok(
    !JSON.stringify(data).includes(
      "Simulated database failure"
    )
  );
});

test("Store overview response is not cached", async t => {
  const { request } = await setup(t);

  const response = await request();

  assert.equal(response.status, 200);

  assert.equal(
    response.headers.get("cache-control"),
    "no-store"
  );
});
