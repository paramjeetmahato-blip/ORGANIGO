const test = require("node:test");
const assert = require("node:assert/strict");
const { businessId } = require("../utils/businessId");
test("business IDs preserve the complete existing identifier", () => {
  const id = "abcdef0123456789abcdef01";
  assert.equal(businessId("product", id), "PRD-ABCDEF0123456789ABCDEF01");
  assert.notEqual(businessId("store", id), businessId("product", id));
  assert.notEqual(businessId("product", id), businessId("product", "abcdef0123456789abcdef02"));
});
test("invalid IDs and types are rejected", () => {
  assert.throws(() => businessId("product", "123"));
  assert.throws(() => businessId("toString", "abcdef0123456789abcdef01"));
});
