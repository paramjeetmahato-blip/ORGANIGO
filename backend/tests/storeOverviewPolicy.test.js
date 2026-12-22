const test = require("node:test");
const assert = require("node:assert/strict");

const {
  parseStoreOverviewQuery: parse
} = require("../utils/storeOverviewPolicy");

test("Default query includes all stores", () => {
  assert.deepEqual(parse(), {
    filter: {},
    page: 1,
    limit: 25,
    skip: 0
  });
});

test("Own stores filter", () => {
  assert.equal(
    parse({ type: "OWN" }).filter.branchType,
    "OWN"
  );
});

test("Franchise stores filter", () => {
  assert.equal(
    parse({ type: "FRANCHISE" }).filter.branchType,
    "FRANCHISE"
  );
});

test("Partner stores filter", () => {
  assert.equal(
    parse({ type: "PARTNER" }).filter.branchType,
    "PARTNER"
  );
});

test("Active stores filter", () => {
  assert.equal(
    parse({ status: "ACTIVE" }).filter.isActive,
    true
  );
});

test("Inactive stores filter", () => {
  assert.equal(
    parse({ status: "INACTIVE" }).filter.isActive,
    false
  );
});

test("Pagination calculates correct offset", () => {
  assert.equal(
    parse({ page: "3", limit: "25" }).skip,
    50
  );
});

test("Invalid page rejected", () => {
  assert.throws(() => parse({ page: "0" }));
});

test("Oversized limit rejected", () => {
  assert.throws(() => parse({ limit: "101" }));
});

test("Invalid store type rejected", () => {
  assert.throws(() => parse({ type: "INVALID" }));
});

test("Invalid store status rejected", () => {
  assert.throws(() => parse({ status: "INVALID" }));
});

test("Search includes five allowed fields", () => {
  const result = parse({ search: "Chaibasa" });
  assert.equal(result.filter.$or.length, 5);
});

test("Regex characters treated as literal text", () => {
  const result = parse({ search: ".*" });
  const regex = result.filter.$or[0].branchName;

  assert.equal(regex.test("Any Store"), false);
  assert.equal(regex.test(".*"), true);
});

test("Object search injection rejected", () => {
  assert.throws(() =>
    parse({ search: { $ne: "" } })
  );
});

test("Oversized search rejected", () => {
  assert.throws(() =>
    parse({ search: "A".repeat(101) })
  );
});

test("Array pagination rejected", () => {
  assert.throws(() =>
    parse({ page: ["1", "2"] })
  );
});

test("Blank search ignored", () => {
  assert.deepEqual(
    parse({ search: "   " }).filter,
    {}
  );
});
