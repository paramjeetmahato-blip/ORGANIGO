// Each integration suite owns an isolated test signing key.
process.env.JWT_SECRET = require("node:crypto").randomBytes(32).toString("hex");

const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const express = require("express");

const User = require("../models/User");
const Branch = require("../models/Branch");
const Organization = require("../models/Organization");
const Member = require("../models/OrganizationMember");
const KitchenProfile = require("../models/KitchenProfile");
const SecurityAudit = require("../models/SecurityAudit");

const { createLoginToken } = require("../utils/loginToken");
const { createAdminSession } = require("../utils/adminSessionService");

const router = require("../routes/kitchens");

const uri = process.env.COMMERCE_TEST_URI;

test("Kitchen API security and atomic audit", {
  skip: !uri
}, async t => {

  assert.match(
    uri,
    /^mongodb:\/\/127\.0\.0\.1:\d+\/?(?:\?replicaSet=[a-zA-Z0-9_-]+)?$/
  );

  const dbName = "kitchen_test_" +
    new mongoose.Types.ObjectId();

  await mongoose.connect(uri, { dbName });

  let server;

  t.after(async () => {
    try {
      if (server) {
        await new Promise(resolve =>
          server.close(resolve)
        );
      }

      if (mongoose.connection.name === dbName) {
        await mongoose.connection.dropDatabase();
      }
    } finally {
      await mongoose.disconnect();
    }
  });

  await Promise.all(
    Object.values(mongoose.models)
      .map(model => model.init())
  );

  const organization = await Organization.create({
    organizationCode: "KITCHEN_TEST",
    businessName: "Test Kitchen",
    approvalStatus: "APPROVED"
  });

  const otherOrganization = await Organization.create({
    organizationCode: "OTHER_TEST",
    businessName: "Other Kitchen",
    approvalStatus: "APPROVED"
  });

  const branch = await Branch.create({
    organizationId: organization._id,
    branchCode: "KITCHEN_ONE",
    branchName: "Kitchen One",
    branchType: "OWN"
  });

  const otherBranch = await Branch.create({
    organizationId: organization._id,
    branchCode: "KITCHEN_TWO",
    branchName: "Kitchen Two",
    branchType: "OWN"
  });

  const foreignBranch = await Branch.create({
    organizationId: otherOrganization._id,
    branchCode: "FOREIGN_ONE",
    branchName: "Foreign Kitchen",
    branchType: "PARTNER"
  });

  const manager = await User.create({
    name: "Test Manager",
    phone: "9000000021",
    password: "test-only-unused",
    role: "admin"
  });

  const customer = await User.create({
    name: "Test Customer",
    phone: "9000000022",
    password: "test-only-unused",
    role: "customer"
  });

  const employee = await User.create({
    name: "Test Employee",
    phone: "9000000023",
    password: "test-only-unused",
    role: "admin"
  });

  const membership = await Member.create({
    organizationId: organization._id,
    userId: manager._id,
    role: "STORE_MANAGER",
    status: "ACTIVE",
    accessScope: "SELECTED_BRANCHES",
    branchIds: [branch._id]
  });

  await Member.create({
    organizationId: organization._id,
    userId: employee._id,
    role: "PACKING_STAFF",
    status: "ACTIVE",
    accessScope: "SELECTED_BRANCHES",
    branchIds: [branch._id]
  });

  const app = express();

  app.use(express.json());
  app.use("/api/kitchens", router);

  await new Promise(resolve => {
    server = app.listen(0, "127.0.0.1", resolve);
  });

  const base = "http://127.0.0.1:" +
    server.address().port +
    "/api/kitchens/stores/";

  const config = {
    services: ["SCHOOL_TIFFIN", "MEALS"],
    acceptsOneTimeOrders: true,
    acceptsSubscriptions: true,
    dailyMealCapacity: 200
  };

  async function request(
    user,
    store = branch,
    method = "GET",
    body
  ) {
    const headers = {
      "Content-Type": "application/json"
    };

    if (user) {
      headers.Authorization = "Bearer " +
        createLoginToken(
          user,
          process.env.JWT_SECRET,
          user.role === "admin"
            ? await createAdminSession(user, {}, "operations")
            : undefined,
          user.role === "admin" ? "operations" : undefined
        );
    }

    if (
      method === "PUT" &&
      body &&
      !Object.hasOwn(body, "expectedVersion")
    ) {
      const current = await KitchenProfile.findOne({
        branchId: store._id
      }).lean();

      body = {
        ...body,
        expectedVersion: current ? current.__v : null
      };
    }

    const response = await fetch(
      base + store.id,
      {
        method,
        headers,
        ...(body === undefined
          ? {}
          : { body: JSON.stringify(body) })
      }
    );

    return {
      status: response.status,
      data: await response.json()
    };
  }

  await t.test("Unauthenticated access rejected", async () => {
    assert.equal((await request(null)).status, 401);
  });

  await t.test("Customer rejected", async () => {
    assert.equal((await request(customer)).status, 403);
  });

  await t.test("Packing staff rejected", async () => {
    assert.equal((await request(employee)).status, 403);
  });

  await t.test("Cross-store access rejected", async () => {
    assert.equal(
      (await request(manager, otherBranch)).status,
      403
    );

    assert.equal(
      (await request(manager, otherBranch, "PUT", config)).status,
      403
    );
  });

  await t.test("Cross-organization access rejected", async () => {
    assert.equal(
      (await request(manager, foreignBranch, "PUT", config)).status,
      403
    );
  });

  await t.test("Unauthorized fields rejected", async () => {
    const result = await request(
      manager, branch, "PUT",
      {...config, organizationId: otherOrganization.id}
    );

    assert.equal(result.status, 400);
    assert.equal(await KitchenProfile.countDocuments(), 0);
  });

  await t.test("Premature activation rejected", async () => {
    const result = await request(
      manager, branch, "PUT",
      {...config, isActive: true, acceptingOrders: true}
    );

    assert.equal(result.status, 409);
  });

  await t.test("Authorized save and audit", async () => {
    const result = await request(
      manager, branch, "PUT", config
    );

    assert.equal(result.status, 200, result.data.message);
    assert.equal(result.data.auditRecorded, true);

    const profile = await KitchenProfile.findOne({
      branchId: branch._id
    });

    assert.equal(profile.dailyMealCapacity, 200);
    assert.equal(profile.isActive, false);

    const audit = await SecurityAudit.findOne({
      event: "KITCHEN_PROFILE_UPDATED",
      targetId: branch._id
    });

    assert.ok(audit);
    assert.equal(String(audit.actorId), manager.id);
  });

  await t.test("Authorized profile read", async () => {
    const result = await request(manager);

    assert.equal(result.status, 200);
    assert.equal(result.data.profile.dailyMealCapacity, 200);
  });

  await t.test("Audit failure rolls back update", async st => {
    const mock = st.mock.method(
      SecurityAudit,
      "create",
      async () => {
        throw new Error("Simulated audit failure");
      }
    );

    try {
      const result = await request(
        manager, branch, "PUT",
        {...config, dailyMealCapacity: 500}
      );

      assert.equal(result.status, 500);
    } finally {
      mock.mock.restore();
    }

    const profile = await KitchenProfile.findOne({
      branchId: branch._id
    });

    assert.equal(profile.dailyMealCapacity, 200);

    assert.equal(await SecurityAudit.countDocuments({
      event: "KITCHEN_PROFILE_UPDATED"
    }), 1);
  });

  await t.test("Repeated save keeps one profile", async () => {
    const result = await request(
      manager, branch, "PUT",
      {...config, dailyMealCapacity: 250}
    );

    assert.equal(result.status, 200);
    assert.equal(await KitchenProfile.countDocuments(), 1);
  });


  // KITCHEN_VERSION_TESTS_V1

  await t.test("Missing configuration version rejected", async () => {
    const result = await request(
      manager, branch, "PUT",
      {...config, expectedVersion: undefined}
    );

    assert.equal(result.status, 400);
  });

  await t.test("Invalid configuration versions rejected", async () => {
    for (const version of [-1, 1.5, "0", {}, []]) {
      const result = await request(
        manager, branch, "PUT",
        {...config, expectedVersion: version}
      );

      assert.equal(result.status, 400);
    }
  });

  await t.test("Existing profile cannot be recreated", async () => {
    const result = await request(
      manager, branch, "PUT",
      {...config, expectedVersion: null}
    );

    assert.equal(result.status, 409);
    assert.equal(await KitchenProfile.countDocuments(), 1);
  });

  await t.test("Competing kitchen edits allow only one update", async () => {
    const before = await KitchenProfile.findOne({
      branchId: branch._id
    }).lean();

    const auditFilter = {
      event: "KITCHEN_PROFILE_UPDATED",
      targetId: branch._id
    };

    const auditCount = await SecurityAudit.countDocuments(
      auditFilter
    );

    const results = await Promise.all([
      request(manager, branch, "PUT", {
        ...config,
        dailyMealCapacity: 300,
        expectedVersion: before.__v
      }),

      request(manager, branch, "PUT", {
        ...config,
        dailyMealCapacity: 400,
        expectedVersion: before.__v
      })
    ]);

    assert.deepEqual(
      results.map(result => result.status).sort(),
      [200, 409]
    );

    const winner = results.find(
      result => result.status === 200
    );

    const after = await KitchenProfile.findOne({
      branchId: branch._id
    }).lean();

    assert.equal(
      after.dailyMealCapacity,
      winner.data.profile.dailyMealCapacity
    );

    assert.equal(after.__v, before.__v + 1);

    assert.equal(
      await SecurityAudit.countDocuments(auditFilter),
      auditCount + 1
    );

    const stale = await request(
      manager, branch, "PUT", {
        ...config,
        dailyMealCapacity: 999,
        expectedVersion: before.__v
      }
    );

    assert.equal(stale.status, 409);

    const finalProfile = await KitchenProfile.findOne({
      branchId: branch._id
    }).lean();

    assert.equal(
      finalProfile.dailyMealCapacity,
      after.dailyMealCapacity
    );
  });

  await t.test("Suspended employee rejected", async () => {
    await Member.updateOne(
      {_id: membership._id},
      {$set: {status: "SUSPENDED"}}
    );

    assert.equal((await request(manager)).status, 403);

    await Member.updateOne(
      {_id: membership._id},
      {$set: {status: "ACTIVE"}}
    );
  });


  // KITCHEN_SUPERADMIN_SECURITY_V1

  await t.test("Super Admin requires a valid session", async st => {
    const AdminSession = require("../models/AdminSession");

    const superadmin = await User.create({
      name: "Kitchen Test Super Admin",
      phone: "9000000024",
      password: "test-only-unused",
      role: "superadmin"
    });

    const sessionId = "a".repeat(64);
    let validSession = true;

    const mock = st.mock.method(
      AdminSession,
      "updateOne",
      async () => ({
        matchedCount: validSession ? 1 : 0
      })
    );

    async function superRequest(sid, store = branch) {
      const token = createLoginToken(
        superadmin,
        process.env.JWT_SECRET,
        sid,
        sid ? "super-admin" : undefined
      );

      const response = await fetch(base + store.id, {
        headers: {
          Authorization: "Bearer " + token
        }
      });

      return response.status;
    }

    try {
      assert.equal(await superRequest(undefined), 401);
      assert.equal(await superRequest(sessionId), 200);

      assert.equal(
        await superRequest(sessionId, foreignBranch),
        200
      );

      validSession = false;

      assert.equal(await superRequest(sessionId), 401);

    } finally {
      mock.mock.restore();
    }
  });

  await t.test("Inactive organization rejected", async () => {
    await Organization.updateOne(
      {_id: organization._id},
      {$set: {isActive: false}}
    );

    assert.equal((await request(manager)).status, 403);
  });
});
