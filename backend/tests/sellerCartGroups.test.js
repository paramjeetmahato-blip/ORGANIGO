const test = require("node:test");
const assert = require("node:assert/strict");

const {
  sellerCartGroups
} = require("../utils/sellerCartGroups");

const productId = "a".repeat(24);
const storeA = "STR-" + "A".repeat(24);
const storeB = "STR-" + "B".repeat(24);

test("Selected sellers and automatic seller stay separate", () => {
  const groups = sellerCartGroups([
    {productId, storeId:storeA, quantity:2},
    {productId, storeId:storeB, quantity:3},
    {productId, quantity:1}
  ]);

  assert.equal(groups.length, 3);
  assert.equal(groups[0].storeId, storeA);
  assert.equal(groups[1].storeId, storeB);
  assert.equal(groups[2].storeId, null);
});

test("Products from same seller stay together", () => {
  const groups = sellerCartGroups([
    {productId, storeId:storeA, quantity:2},
    {
      productId:"b".repeat(24),
      storeId:storeA,
      quantity:1
    }
  ]);

  assert.equal(groups.length, 1);
  assert.equal(groups[0].items.length, 2);
});

test("Empty cart returns no seller groups", () => {
  assert.deepEqual(sellerCartGroups([]), []);
});
