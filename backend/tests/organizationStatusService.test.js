const test = require("node:test");
const assert = require("node:assert/strict");

const Organization = require("../models/Organization");

const {
  updateOrganizationStatus
} = require("../utils/organizationStatusService");

const ID = "507f1f77bcf86cd799439011";

const cases = [
  ["approve", "PENDING", "APPROVED", true],
  ["reject", "PENDING", "REJECTED", false],
  ["suspend", "APPROVED", "SUSPENDED", false],
  ["reactivate", "SUSPENDED", "APPROVED", true]
];

for (const [action, from, to, active] of cases) {
  test(action + " uses atomic status conditions", async t => {
    t.mock.method(
      Organization,
      "findOneAndUpdate",
      async (filter, update, options) => {
        assert.deepEqual(filter, {
          _id: ID,
          approvalStatus: from
        });

        assert.deepEqual(update, {
          $set: {
            approvalStatus: to,
            isActive: active
          }
        });

        assert.equal(options.returnDocument, "after");
        assert.equal(options.runValidators, true);

        return {
          _id: ID,
          approvalStatus: to,
          isActive: active
        };
      }
    );

    const result = await updateOrganizationStatus(ID, action);

    assert.equal(result.success, true);
    assert.equal(result.status, 200);
    assert.equal(result.organization.approvalStatus, to);
  });
}

test("Invalid ID is rejected before database access", async t => {
  const mock = t.mock.method(
    Organization,
    "findOneAndUpdate",
    async () => {
      throw new Error("Unexpected database access");
    }
  );

  const result = await updateOrganizationStatus(
    "invalid-id",
    "approve"
  );

  assert.equal(result.status, 400);
  assert.equal(mock.mock.callCount(), 0);
});

test("Invalid action is rejected before database access", async t => {
  const mock = t.mock.method(
    Organization,
    "findOneAndUpdate",
    async () => {
      throw new Error("Unexpected database access");
    }
  );

  const result = await updateOrganizationStatus(ID, "delete");

  assert.equal(result.status, 400);
  assert.equal(mock.mock.callCount(), 0);
});

test("Conflicting status returns 409", async t => {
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

  const result = await updateOrganizationStatus(ID, "approve");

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

  const result = await updateOrganizationStatus(ID, "approve");

  assert.equal(result.status, 404);
});

test("Database failure is propagated safely", async t => {
  t.mock.method(
    Organization,
    "findOneAndUpdate",
    async () => {
      throw new Error("Simulated database failure");
    }
  );

  await assert.rejects(
    updateOrganizationStatus(ID, "approve"),
    /Simulated database failure/
  );
});

test("Competing approval requests allow one transition", async t => {
  let currentStatus = "PENDING";

  t.mock.method(
    Organization,
    "findOneAndUpdate",
    async (filter, update) => {
      if (filter.approvalStatus !== currentStatus) {
        return null;
      }

      currentStatus = update.$set.approvalStatus;

      return {
        _id: ID,
        ...update.$set
      };
    }
  );

  t.mock.method(
    Organization,
    "exists",
    async () => ({ _id: ID })
  );

  const results = await Promise.all([
    updateOrganizationStatus(ID, "approve"),
    updateOrganizationStatus(ID, "reject")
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
