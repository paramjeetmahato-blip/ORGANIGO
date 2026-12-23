const test = require("node:test");
const assert = require("node:assert/strict");

const {
  validateKitchenConfiguration: validate
} = require("../utils/kitchenValidation");

const valid = {
  services: ["SCHOOL_TIFFIN", "MEALS"],
  acceptsOneTimeOrders: true,
  acceptsSubscriptions: true,
  acceptingOrders: true,
  preparationMinutes: 30,
  dailyMealCapacity: 200,
  isActive: true
};

test("Kitchen is inactive by default", () => {
  const result = validate({});
  assert.equal(result.isActive, false);
  assert.equal(result.acceptingOrders, false);
});

test("Valid own kitchen configuration", () => {
  assert.deepEqual(validate(valid), valid);
});

test("Valid restaurant configuration", () => {
  assert.deepEqual(
    validate({...valid, services: ["RESTAURANT"]}).services,
    ["RESTAURANT"]
  );
});

test("Subscription-only kitchen supported", () => {
  assert.equal(validate({
    ...valid,
    acceptsOneTimeOrders: false
  }).acceptsSubscriptions, true);
});

const invalidCases = [
  ["Invalid services", {services: ["UNKNOWN"]}],
  ["Duplicate services", {services: ["MEALS", "MEALS"]}],
  ["Empty active kitchen services", {services: []}],
  ["Negative capacity", {dailyMealCapacity: -1}],
  ["Fractional capacity", {dailyMealCapacity: 2.5}],
  ["Zero active capacity", {dailyMealCapacity: 0}],
  ["Excessive capacity", {dailyMealCapacity: 100001}],
  ["Invalid preparation time", {preparationMinutes: 0}],
  ["Fractional preparation time", {preparationMinutes: 1.5}],
  ["Excessive preparation time", {preparationMinutes: 1441}],
  ["Invalid boolean", {isActive: "true"}],
  ["Inactive kitchen accepting orders", {isActive: false}],
  ["No purchase mode", {
    acceptsOneTimeOrders: false,
    acceptsSubscriptions: false
  }],
  ["Organization injection", {organizationId: "fake"}],
  ["Branch injection", {branchId: "fake"}],
  ["MongoDB operator injection", {$set: {isActive: true}}],
  ["Protected ID injection", {_id: "fake"}]
];

for (const [name, patch] of invalidCases) {
  test(name + " rejected", () => {
    assert.throws(() => validate({...valid, ...patch}));
  });
}

test("Array payload rejected", () => {
  assert.throws(() => validate([]));
});

test("Null payload rejected", () => {
  assert.throws(() => validate(null));
});

test("Prototype injection rejected", () => {
  const payload = Object.create({isActive: true});
  assert.throws(() => validate(payload));
});

test("Returned services do not mutate input", () => {
  const result = validate(valid);
  result.services.push("JUICES");
  assert.equal(valid.services.length, 2);
});
