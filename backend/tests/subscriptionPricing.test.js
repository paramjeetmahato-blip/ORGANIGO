const test = require("node:test");
const assert = require("node:assert/strict");

const {
  calculateSubscriptionPrice,
} = require("../utils/subscriptionPricing");

const subscription = {
  enabled: true,
  purchaseMode: "BOTH",
  allowedFrequencies: ["DAILY", "WEEKLY"],
  discountType: "PERCENTAGE",
  discountValue: 1000,
};

const valid = {
  subscription,
  regularPaise: 6000,
  purchasePaise: 4000,
  minimumMarginBps: 1000,
};

test("Calculate 10 percent subscription discount", () => {
  assert.equal(
    calculateSubscriptionPrice(valid).subscriptionPaise,
    5400
  );
});

test("Calculate fixed subscription discount", () => {
  assert.equal(calculateSubscriptionPrice({
    ...valid,
    subscription: {
      ...subscription,
      discountType: "FIXED",
      discountValue: 500,
    },
  }).subscriptionPaise, 5500);
});

test("Calculate multiple pack subscription price", () => {
  assert.equal(calculateSubscriptionPrice({
    ...valid, quantity: 2,
  }).subscriptionTotal, 10800);
});

test("Calculate subscription savings", () => {
  assert.equal(calculateSubscriptionPrice({
    ...valid, quantity: 2,
  }).savings, 1200);
});

test("Reject loss-making subscription", () => {
  assert.throws(() => calculateSubscriptionPrice({
    ...valid, purchasePaise: 5500,
  }));
});

test("Reject discount exceeding product price", () => {
  assert.throws(() => calculateSubscriptionPrice({
    ...valid,
    subscription: {
      ...subscription,
      discountType: "FIXED",
      discountValue: 7000,
    },
  }));
});

test("Reject disabled subscription", () => {
  assert.throws(() => calculateSubscriptionPrice({
    ...valid, subscription: {},
  }));
});

test("Reject missing purchase cost", () => {
  assert.throws(() => calculateSubscriptionPrice({
    ...valid, purchasePaise: undefined,
  }));
});

test("Reject invalid quantity", () => {
  assert.throws(() => calculateSubscriptionPrice({
    ...valid, quantity: -1,
  }));
});

test("Protect margin including additional costs", () => {
  assert.throws(() => calculateSubscriptionPrice({
    ...valid, additionalCostPaise: 1000,
  }));
});
