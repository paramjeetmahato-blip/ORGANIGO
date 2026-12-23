const test = require("node:test");
const assert = require("node:assert/strict");

const {
  cartIdentity,
  normalizeSeller
} = require("../utils/cartIdentity");

const product = "aaaaaaaaaaaaaaaaaaaaaaaa";
const storeA = "STR-" + "A".repeat(24);
const storeB = "STR-" + "B".repeat(24);

test("Same product from different stores has unique identity", () => {
  assert.notEqual(
    cartIdentity(product, storeA),
    cartIdentity(product, storeB)
  );
});

test("Legacy cart supports automatic seller", () => {
  assert.equal(
    cartIdentity(product),
    product + ":AUTO"
  );
});

test("Same product and seller have stable identity", () => {
  assert.equal(
    cartIdentity(product, storeA),
    cartIdentity(product, storeA)
  );
});

test("Invalid seller and product IDs are rejected", () => {
  assert.throws(() => normalizeSeller("INVALID"));
  assert.throws(() => cartIdentity("INVALID"));
});
