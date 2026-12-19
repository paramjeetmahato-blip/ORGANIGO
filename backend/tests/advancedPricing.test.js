const test = require("node:test");
const assert = require("node:assert/strict");

const {
  calculatePrice
} = require("../utils/advancedPricing");

const config = {
  regularPaise: 4000,
  purchasePaise: 2500,
  minimumMarginBps: 1000,
  bulkEnabled: true,
  tiers: [
    { minQuantity: 2, unitPaise: 3800 },
    { minQuantity: 3, unitPaise: 3700 },
    { minQuantity: 5, unitPaise: 3500 },
    { minQuantity: 10, unitPaise: 3300 },
  ],
};

for (const [quantity, expected] of [
  [1, 4000],
  [2, 7600],
  [3, 11100],
  [5, 17500],
  [10, 33000],
]) {
  test(`Bulk pricing for ${quantity} units`, () => {
    assert.equal(
      calculatePrice({ ...config, quantity }).total,
      expected
    );
  });
}

test("Bulk discount disabled", () => {
  assert.equal(calculatePrice({
    ...config,
    quantity: 5,
    bulkEnabled: false,
  }).total, 20000);
});

test("Preparation charges", () => {
  assert.equal(calculatePrice({
    ...config,
    quantity: 2,
    preparationPaise: 900,
  }).total, 9400);
});

test("Packaging charges", () => {
  assert.equal(calculatePrice({
    ...config,
    quantity: 2,
    packagingPaise: 100,
  }).total, 7800);
});

test("Reject loss-making prices", () => {
  assert.throws(() => calculatePrice({
    ...config,
    quantity: 10,
    purchasePaise: 3500,
  }));
});

test("Reject invalid quantity", () => {
  assert.throws(() => calculatePrice({
    ...config,
    quantity: -1,
  }));
});

test("Reject increasing bulk prices", () => {
  assert.throws(() => calculatePrice({
    ...config,
    quantity: 5,
    tiers: [
      { minQuantity: 2, unitPaise: 3500 },
      { minQuantity: 5, unitPaise: 3800 },
    ],
  }));
});

test("Calculate customer savings", () => {
  assert.equal(calculatePrice({
    ...config,
    quantity: 10,
  }).savings, 7000);
});
