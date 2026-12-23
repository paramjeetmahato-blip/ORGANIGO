const test = require("node:test");
const assert = require("node:assert/strict");

const {
  normalizeSellerCart
} = require("../utils/normalizeSellerCart");

const productId = "a".repeat(24);
const storeA = "STR-" + "A".repeat(24);
const storeB = "STR-" + "B".repeat(24);

test("Different sellers remain separate", () => {
  const rows = normalizeSellerCart([
    {productId, storeId:storeA, quantity:2},
    {productId, storeId:storeB, quantity:3}
  ]);

  assert.equal(rows.length, 2);
  assert.equal(rows[0].quantity, 2);
  assert.equal(rows[1].quantity, 3);
});

test("Same seller quantities merge", () => {
  const rows = normalizeSellerCart([
    {productId, storeId:storeA, quantity:2},
    {productId, storeId:storeA, quantity:3}
  ]);

  assert.equal(rows.length, 1);
  assert.equal(rows[0].quantity, 5);
});

test("Legacy automatic seller remains supported", () => {
  const rows = normalizeSellerCart([
    {productId, quantity:2}
  ]);

  assert.equal(rows[0].storeId, null);
});

test("Quantity limit cannot be bypassed using sellers", () => {
  assert.throws(() => normalizeSellerCart([
    {productId, storeId:storeA, quantity:60},
    {productId, storeId:storeB, quantity:60}
  ]));
});

test("Invalid seller and quantity rejected", () => {
  assert.throws(() => normalizeSellerCart([
    {productId, storeId:"INVALID", quantity:1}
  ]));

  assert.throws(() => normalizeSellerCart([
    {productId, quantity:-1}
  ]));
});
