const test = require("node:test");
const assert = require("node:assert/strict");

const Branch = require("../models/Branch");

const {
  updateStoreProfile
} = require("../utils/storeProfileService");

const id = "507f1f77bcf86cd799439012";
const version = "2026-12-22T06:00:00.000Z";

function query(result) {
  return {
    select() {
      return this;
    },
    maxTimeMS(value) {
      assert.equal(value, 5000);
      return this;
    },
    async lean() {
      return result;
    }
  };
}

function setup(t, options = {}) {
  const update = t.mock.method(
    Branch,
    "findOneAndUpdate",
    (filter, operation, config) => {
      assert.equal(filter._id, id);
      assert.equal(
        filter.updatedAt.toISOString(),
        version
      );

      assert.equal(config.returnDocument, "after");
      assert.equal(config.runValidators, true);
      assert.equal(config.timestamps, false);

      assert.ok(
        operation.$set.updatedAt.getTime() >
        Date.parse(version)
      );

      if (options.inspect) {
        options.inspect(filter, operation);
      }

      if (options.databaseFailure) {
        throw new Error("Database unavailable");
      }

      return query(
        options.noMatch
          ? null
          : {
              _id: id,
              updatedAt: operation.$set.updatedAt
            }
      );
    }
  );

  const find = t.mock.method(
    Branch,
    "findById",
    () => query(options.existing || null)
  );

  return { update, find };
}

function profile(fields = {}) {
  return {
    expectedUpdatedAt: version,
    branchName: "Test Store",
    ...fields
  };
}

test("Invalid store ID rejected before database access", async t => {
  const { update } = setup(t);

  const result = await updateStoreProfile(
    "invalid",
    profile()
  );

  assert.equal(result.status, 400);
  assert.equal(update.mock.callCount(), 0);
});

test("Protected fields rejected before database access", async t => {
  const { update } = setup(t);

  const result = await updateStoreProfile(
    id,
    profile({ isActive: false })
  );

  assert.equal(result.status, 400);
  assert.equal(update.mock.callCount(), 0);
});

test("Valid profile update succeeds", async t => {
  const { update, find } = setup(t);

  const result = await updateStoreProfile(
    id,
    profile()
  );

  assert.equal(result.success, true);
  assert.equal(result.status, 200);
  assert.equal(update.mock.callCount(), 1);
  assert.equal(find.mock.callCount(), 0);
});

test("Only approved fields are updated", async t => {
  setup(t, {
    inspect(filter, operation) {
      assert.deepEqual(
        Object.keys(operation.$set).sort(),
        ["branchName", "updatedAt"]
      );
    }
  });

  await updateStoreProfile(id, profile());
});

test("Address changes require disabled marketplace", async t => {
  setup(t, {
    inspect(filter, operation) {
      assert.equal(filter.marketplaceEnabled, false);
      assert.equal(
        operation.$set["address.city"],
        "Chaibasa"
      );

      assert.equal(
        Object.hasOwn(operation.$set, "address"),
        false
      );
    }
  });

  const result = await updateStoreProfile(
    id,
    profile({
      address: { city: "Chaibasa" }
    })
  );

  assert.equal(result.success, true);
});

test("Missing store returns 404", async t => {
  setup(t, { noMatch: true });

  const result = await updateStoreProfile(
    id,
    profile()
  );

  assert.equal(result.status, 404);
});

test("Stale profile version returns conflict", async t => {
  setup(t, {
    noMatch: true,
    existing: {
      _id: id,
      updatedAt: new Date("2026-12-22T07:00:00.000Z"),
      marketplaceEnabled: false
    }
  });

  const result = await updateStoreProfile(
    id,
    profile()
  );

  assert.equal(result.status, 409);
  assert.match(result.message, /Refresh/);
});

test("Marketplace address modification blocked", async t => {
  setup(t, {
    noMatch: true,
    existing: {
      _id: id,
      updatedAt: new Date(version),
      marketplaceEnabled: true
    }
  });

  const result = await updateStoreProfile(
    id,
    profile({
      address: { city: "Chaibasa" }
    })
  );

  assert.equal(result.status, 409);
  assert.match(result.message, /Disable marketplace/);
});

test("Unexpected configuration conflict handled", async t => {
  setup(t, {
    noMatch: true,
    existing: {
      _id: id,
      updatedAt: new Date(version),
      marketplaceEnabled: false
    }
  });

  const result = await updateStoreProfile(
    id,
    profile()
  );

  assert.equal(result.status, 409);
});

test("Database errors propagate to route handler", async t => {
  setup(t, { databaseFailure: true });

  await assert.rejects(
    updateStoreProfile(id, profile()),
    /Database unavailable/
  );
});
