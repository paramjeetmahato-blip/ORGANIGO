const test = require("node:test");
const assert = require("node:assert/strict");

const {
  validateSubscription,
} = require("../utils/subscriptionValidation");

const valid = {
  purchaseMode: "BOTH",
  enabled: true,
  allowedFrequencies: ["DAILY", "WEEKLY"],
  discountType: "PERCENTAGE",
  discountValue: 1000,
};

test("Existing products default to one-time purchase", () => {
  assert.equal(validateSubscription().enabled, false);
});

test("Accept valid subscription", () => {
  assert.equal(validateSubscription(valid).enabled, true);
});

test("Accept subscription-only mode", () => {
  assert.equal(validateSubscription({
    ...valid,
    purchaseMode: "SUBSCRIPTION_ONLY",
  }).purchaseMode, "SUBSCRIPTION_ONLY");
});

const invalidCases = [
  ["invalid purchase mode", {purchaseMode: "INVALID"}],
  ["inconsistent mode", {enabled: false}],
  ["missing frequency", {allowedFrequencies: []}],
  ["invalid frequency", {allowedFrequencies: ["HOURLY"]}],
  ["duplicate frequency", {allowedFrequencies: ["DAILY", "DAILY"]}],
  ["negative discount", {discountValue: -100}],
  ["100 percent discount", {discountValue: 10000}],
  ["fractional discount", {discountValue: 10.5}],
  ["invalid duration", {minimumDurationDays: 0}],
  ["invalid capacity", {maximumSubscribers: -1}],
  ["unauthorized autopay", {paymentMode: "AUTOPAY"}],
  ["object injection", {purchaseMode: {$ne: null}}],
  ["invalid pause setting", {allowPause: "true"}],
];

for (const [name, changes] of invalidCases) {
  test("Reject " + name, () => {
    assert.throws(() =>
      validateSubscription({...valid, ...changes})
    );
  });
}
