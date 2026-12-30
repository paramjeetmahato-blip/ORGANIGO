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

  const database = t.mock.method(
    Branch,
    "findById",
    id => {
      assert.equal(id, storeId);

      if (options.databaseFailure) {
        throw new Error("Simulated database failure");
      }

      return {
        select(fields) {
          assert.ok(fields.includes("branchName"));
          assert.ok(fields.includes("phone"));
          assert.ok(fields.includes("email"));
          assert.ok(!fields.includes("password"));
          assert.ok(!fields.includes("token"));
          return this;
        },

        populate(config) {
          assert.equal(config.path, "organizationId");
          assert.ok(!config.select.includes("password"));
          return this;
        },

        maxTimeMS(value) {
          assert.equal(value, 5000);
          return this;
        },

        async lean() {
          if (options.notFound) return null;

          return {
            _id: storeId,
            branchName: "Test Store",
            branchCode: "TEST_STORE",
            branchType: "OWN",
            isActive: options.storeActive !== false,
            deliveryRadiusKm: 10
          };
        }
      };
    }
  );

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
    "/api/store-admins/stores/";

  async function request(query = storeId, mode = "valid") {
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


test("Super Admin can read store details", async t => {
  const { request } = await setup(t);

  const response = await request();
  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.success, true);
  assert.equal(data.store.branchName, "Test Store");
});

test("Inactive store details remain accessible", async t => {
  const { request } = await setup(t, {
    storeActive: false
  });

  const response = await request();
  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.store.isActive, false);
});

test("Missing authentication rejected", async t => {
  const { request, database } = await setup(t);

  const response = await request(undefined, "none");

  assert.equal(response.status, 401);
  assert.equal(database.mock.callCount(), 0);
});

test("Invalid JWT rejected", async t => {
  const { request, database } = await setup(t);

  const response = await request(undefined, "invalid");

  assert.equal(response.status, 401);
  assert.equal(database.mock.callCount(), 0);
});

for (const role of ["customer", "admin", "rider"]) {
  test(role + " cannot read store details", async t => {
    const { request, database } = await setup(t, {
      role
    });

    const response = await request();

    assert.equal(response.status, 403);
    assert.equal(database.mock.callCount(), 0);
  });
}

test("Revoked session rejected", async t => {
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

test("Invalid store ID rejected", async t => {
  const { request, database } = await setup(t);

  const response = await request("invalid-id");

  assert.equal(response.status, 400);
  assert.equal(database.mock.callCount(), 0);
});

test("Missing store returns 404", async t => {
  const { request } = await setup(t, {
    notFound: true
  });

  const response = await request();

  assert.equal(response.status, 404);
});

test("Database failure returns safe 503", async t => {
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

test("Store details response is not cached", async t => {
  const { request } = await setup(t);

  const response = await request();

  assert.equal(response.status, 200);
  assert.equal(
    response.headers.get("cache-control"),
    "no-store"
  );
});
