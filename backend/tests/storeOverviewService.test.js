const test = require("node:test");
const assert = require("node:assert/strict");

const Branch = require("../models/Branch");

const {
  getStoreOverview
} = require("../utils/storeOverviewService");

function mockDatabase(t, options = {}) {
  const calls = {};

  const stores = options.stores || [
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

  const groups = options.groups || [
    {
      _id: { type: "OWN", active: true },
      count: 3
    },
    {
      _id: { type: "FRANCHISE", active: true },
      count: 2
    },
    {
      _id: { type: "PARTNER", active: false },
      count: 1
    }
  ];

  t.mock.method(Branch, "find", filter => {
    calls.filter = filter;

    const chain = {
      select(value) {
        calls.select = value;
        return this;
      },
      populate(value) {
        calls.populate = value;
        return this;
      },
      sort(value) {
        calls.sort = value;
        return this;
      },
      skip(value) {
        calls.skip = value;
        return this;
      },
      limit(value) {
        calls.limit = value;
        return this;
      },
      maxTimeMS(value) {
        calls.timeout = value;
        return this;
      },
      async lean() {
        return stores;
      }
    };

    return chain;
  });

  t.mock.method(Branch, "countDocuments", filter => {
    calls.countFilter = filter;

    return {
      async maxTimeMS() {
        return options.total ?? stores.length;
      }
    };
  });

  t.mock.method(Branch, "aggregate", pipeline => {
    calls.pipeline = pipeline;

    return {
      async option() {
        return groups;
      }
    };
  });

  return calls;
}

test("Overview includes active and inactive stores", async t => {
  const calls = mockDatabase(t);

  const result = await getStoreOverview({});

  assert.equal(result.success, true);
  assert.equal(result.status, 200);
  assert.deepEqual(calls.filter, {});
  assert.equal(result.stores.length, 2);
  assert.equal(result.stores[1].isActive, false);
});

test("Global statistics calculated correctly", async t => {
  mockDatabase(t);

  const result = await getStoreOverview({});

  assert.deepEqual(result.statistics, {
    total: 6,
    active: 5,
    inactive: 1,
    own: 3,
    franchise: 2,
    partner: 1
  });
});

test("Store type and status filters applied", async t => {
  const calls = mockDatabase(t);

  await getStoreOverview({
    type: "PARTNER",
    status: "INACTIVE"
  });

  assert.deepEqual(calls.filter, {
    branchType: "PARTNER",
    isActive: false
  });

  assert.deepEqual(calls.countFilter, calls.filter);
});

test("Global statistics remain independent of filters", async t => {
  const calls = mockDatabase(t);

  const result = await getStoreOverview({
    type: "OWN"
  });

  assert.equal(result.statistics.total, 6);

  assert.equal(
    calls.pipeline.some(stage => "$match" in stage),
    false
  );
});

test("Pagination is applied correctly", async t => {
  const calls = mockDatabase(t, { total: 63 });

  const result = await getStoreOverview({
    page: "2",
    limit: "25"
  });

  assert.equal(calls.skip, 25);
  assert.equal(calls.limit, 25);

  assert.deepEqual(result.pagination, {
    page: 2,
    limit: 25,
    total: 63,
    totalPages: 3
  });
});

test("Empty database returns zero statistics", async t => {
  mockDatabase(t, {
    stores: [],
    groups: [],
    total: 0
  });

  const result = await getStoreOverview({});

  assert.equal(result.stores.length, 0);
  assert.equal(result.statistics.total, 0);
  assert.equal(result.pagination.totalPages, 0);
});

test("Invalid query rejected before database access", async t => {
  const mock = t.mock.method(
    Branch,
    "find",
    () => {
      throw new Error("Unexpected database access");
    }
  );

  const result = await getStoreOverview({
    limit: "500"
  });

  assert.equal(result.status, 400);
  assert.equal(mock.mock.callCount(), 0);
});

test("Database execution timeout is configured", async t => {
  const calls = mockDatabase(t);

  await getStoreOverview({});

  assert.equal(calls.timeout, 5000);
});

test("Only selected store fields are requested", async t => {
  const calls = mockDatabase(t);

  await getStoreOverview({});

  assert.ok(calls.select.includes("branchName"));
  assert.ok(calls.select.includes("isActive"));
  assert.ok(!calls.select.includes("password"));
  assert.ok(!calls.select.includes("secret"));

  assert.equal(
    calls.populate.path,
    "organizationId"
  );
});

test("Database failure is propagated", async t => {
  t.mock.method(Branch, "find", () => {
    throw new Error("Simulated database failure");
  });

  await assert.rejects(
    getStoreOverview({}),
    /Simulated database failure/
  );
});
