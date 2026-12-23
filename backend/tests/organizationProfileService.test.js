const test = require("node:test");
const assert = require("node:assert/strict");

const Organization = require("../models/Organization");

const {
  updateOrganizationProfile
} = require("../utils/organizationProfileService");

const ID = "507f1f77bcf86cd799439011";
const VERSION = "2026-12-22T10:00:00.000Z";

test("Profile update uses expected database version", async t => {
  t.mock.method(
    Organization,
    "findOneAndUpdate",
    async (filter, update, options) => {
      assert.equal(filter._id, ID);

      assert.equal(
        filter.updatedAt.toISOString(),
        VERSION
      );

      assert.deepEqual(update, {
        $set: {
          businessName: "Test Store",
          "address.city": "Chaibasa"
        }
      });

      assert.equal(options.returnDocument, "after");
      assert.equal(options.runValidators, true);

      return {
        _id: ID,
        businessName: "Test Store"
      };
    }
  );

  const result = await updateOrganizationProfile(ID, {
    expectedUpdatedAt: VERSION,
    businessName: "Test Store",
    address: {
      city: "Chaibasa"
    }
  });

  assert.equal(result.success, true);
  assert.equal(result.status, 200);
});

test("Invalid organization ID rejected", async () => {
  const result = await updateOrganizationProfile(
    "invalid",
    {}
  );

  assert.equal(result.status, 400);
});

test("Missing version rejected", async () => {
  const result = await updateOrganizationProfile(ID, {
    businessName: "Test Store"
  });

  assert.equal(result.status, 400);
});

test("Invalid version rejected", async () => {
  const result = await updateOrganizationProfile(ID, {
    expectedUpdatedAt: "invalid-date",
    businessName: "Test Store"
  });

  assert.equal(result.status, 400);
});

test("Protected fields rejected before database access", async t => {
  const mock = t.mock.method(
    Organization,
    "findOneAndUpdate",
    async () => {
      throw new Error("Unexpected database access");
    }
  );

  const result = await updateOrganizationProfile(ID, {
    expectedUpdatedAt: VERSION,
    approvalStatus: "APPROVED",
    isActive: true
  });

  assert.equal(result.status, 400);
  assert.equal(mock.mock.callCount(), 0);
});

test("Empty profile update rejected", async () => {
  const result = await updateOrganizationProfile(ID, {
    expectedUpdatedAt: VERSION
  });

  assert.equal(result.status, 400);
});

test("Stale profile version returns 409", async t => {
  t.mock.method(
    Organization,
    "findOneAndUpdate",
    async () => null
  );

  t.mock.method(
    Organization,
    "exists",
    async () => ({ _id: ID })
  );

  const result = await updateOrganizationProfile(ID, {
    expectedUpdatedAt: VERSION,
    businessName: "Updated Store"
  });

  assert.equal(result.success, false);
  assert.equal(result.status, 409);
});

test("Missing organization returns 404", async t => {
  t.mock.method(
    Organization,
    "findOneAndUpdate",
    async () => null
  );

  t.mock.method(
    Organization,
    "exists",
    async () => null
  );

  const result = await updateOrganizationProfile(ID, {
    expectedUpdatedAt: VERSION,
    businessName: "Updated Store"
  });

  assert.equal(result.status, 404);
});

test("Database failure is propagated", async t => {
  t.mock.method(
    Organization,
    "findOneAndUpdate",
    async () => {
      throw new Error("Simulated database failure");
    }
  );

  await assert.rejects(
    updateOrganizationProfile(ID, {
      expectedUpdatedAt: VERSION,
      businessName: "Updated Store"
    }),
    /Simulated database failure/
  );
});

test("Competing edits reject a stale version", async t => {
  let currentVersion = VERSION;

  t.mock.method(
    Organization,
    "findOneAndUpdate",
    async (filter, update) => {
      if (
        filter.updatedAt.toISOString() !== currentVersion
      ) {
        return null;
      }

      currentVersion = "2026-12-22T10:00:01.000Z";

      return {
        _id: ID,
        ...update.$set,
        updatedAt: currentVersion
      };
    }
  );

  t.mock.method(
    Organization,
    "exists",
    async () => ({ _id: ID })
  );

  const results = await Promise.all([
    updateOrganizationProfile(ID, {
      expectedUpdatedAt: VERSION,
      businessName: "Store A"
    }),
    updateOrganizationProfile(ID, {
      expectedUpdatedAt: VERSION,
      businessName: "Store B"
    })
  ]);

  assert.equal(
    results.filter(result => result.success).length,
    1
  );

  assert.equal(
    results.filter(result => result.status === 409).length,
    1
  );
});
