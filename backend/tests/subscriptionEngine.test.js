"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");

const Subscription = require("../models/Subscription");

const {
  validatePricePolicy,
  resolveSubscriptionPrice
} = require("../utils/subscriptionPricePolicy");

const {
  nextDeliveryDate
} = require("../utils/subscriptionSchedule");

const dynamic = {
  department: "Fresh",
  pricingMode: "DYNAMIC",
  maximumUnitPaise: 6000
};

const fixed = {
  department: "Kitchen",
  pricingMode: "FIXED"
};

const pricing = {
  policy: dynamic,
  currentUnitPaise: 4500,
  quantity: 2
};

test("Dynamic price requires confirmation", () => {
  const result = resolveSubscriptionPrice(pricing);
  assert.equal(result.orderAllowed, false);
  assert.equal(result.status, "AWAITING_CONFIRMATION");
});

test("Confirmed dynamic price is accepted", () => {
  const result = resolveSubscriptionPrice({
    ...pricing,
    confirmedUnitPaise: 4500
  });

  assert.equal(result.orderAllowed, true);
  assert.equal(result.totalPaise, 9000);
});

test("Price increase invalidates old confirmation", () => {
  const result = resolveSubscriptionPrice({
    ...pricing,
    currentUnitPaise: 5000,
    confirmedUnitPaise: 4500
  });

  assert.equal(result.orderAllowed, false);
});

test("Maximum price cannot be bypassed", () => {
  const result = resolveSubscriptionPrice({
    ...pricing,
    currentUnitPaise: 6500,
    confirmedUnitPaise: 6500
  });

  assert.equal(result.orderAllowed, false);
  assert.equal(result.status, "PRICE_LIMIT_EXCEEDED");
});

test("Fixed Kitchen price remains unchanged", () => {
  const result = resolveSubscriptionPrice({
    policy: fixed,
    agreedUnitPaise: 6000,
    currentUnitPaise: 8500,
    quantity: 2
  });

  assert.equal(result.totalPaise, 12000);
  assert.equal(result.orderAllowed, true);
});

test("Fresh cannot use fixed pricing", () => {
  assert.throws(() => validatePricePolicy({
    department: "Fresh",
    pricingMode: "FIXED"
  }));
});

test("Mart supports dynamic pricing", () => {
  assert.equal(validatePricePolicy({
    department: "Mart"
  }).pricingMode, "DYNAMIC");
});

test("Negative price rejected", () => {
  assert.throws(() => resolveSubscriptionPrice({
    ...pricing,
    currentUnitPaise: -100
  }));
});

test("Invalid quantity rejected", () => {
  for (const quantity of [0, -1, 1.5, 101, "2"]) {
    assert.throws(() => resolveSubscriptionPrice({
      ...pricing, quantity
    }));
  }
});

test("Unknown pricing fields rejected", () => {
  assert.throws(() => validatePricePolicy({
    ...dynamic,
    adminOverride: true
  }));
});

const schedule = {
  startDate: "2027-01-01",
  frequency: "DAILY"
};

test("Daily schedule", () => {
  assert.equal(nextDeliveryDate({
    ...schedule,
    afterDate: "2027-01-01"
  }), "2027-01-02");
});

test("Alternate days schedule", () => {
  assert.equal(nextDeliveryDate({
    ...schedule,
    frequency: "ALTERNATE_DAYS",
    afterDate: "2027-01-01"
  }), "2027-01-03");
});

test("Weekly schedule", () => {
  assert.equal(nextDeliveryDate({
    ...schedule,
    frequency: "WEEKLY",
    afterDate: "2027-01-01"
  }), "2027-01-08");
});

test("Monthly schedule handles February", () => {
  assert.equal(nextDeliveryDate({
    startDate: "2027-01-31",
    frequency: "MONTHLY",
    afterDate: "2027-01-31"
  }), "2027-02-28");
});

test("Monthly schedule restores original day", () => {
  assert.equal(nextDeliveryDate({
    startDate: "2027-01-31",
    frequency: "MONTHLY",
    afterDate: "2027-02-28"
  }), "2027-03-31");
});

test("Leap year supported", () => {
  assert.equal(nextDeliveryDate({
    startDate: "2028-01-31",
    frequency: "MONTHLY",
    afterDate: "2028-01-31"
  }), "2028-02-29");
});

test("Custom weekdays supported", () => {
  assert.equal(nextDeliveryDate({
    ...schedule,
    frequency: "CUSTOM_DAYS",
    deliveryDays: [1, 3, 5],
    afterDate: "2027-01-01"
  }), "2027-01-04");
});

test("School holiday excluded", () => {
  assert.equal(nextDeliveryDate({
    ...schedule,
    afterDate: "2027-01-25",
    excludedDates: ["2027-01-26"]
  }), "2027-01-27");
});

test("Expired schedule returns null", () => {
  assert.equal(nextDeliveryDate({
    ...schedule,
    endDate: "2027-01-05",
    afterDate: "2027-01-05"
  }), null);
});

test("Invalid dates rejected", () => {
  assert.throws(() => nextDeliveryDate({
    ...schedule,
    startDate: "2027-02-30"
  }));
});

test("Duplicate weekdays rejected", () => {
  assert.throws(() => nextDeliveryDate({
    ...schedule,
    frequency: "CUSTOM_DAYS",
    deliveryDays: [1, 1]
  }));
});

function draft(overrides = {}) {
  return new Subscription({
    customerId: new mongoose.Types.ObjectId(),
    organizationId: new mongoose.Types.ObjectId(),
    branchId: new mongoose.Types.ObjectId(),
    productId: new mongoose.Types.ObjectId(),
    department: "Fresh",
    quantity: 1,
    pricingMode: "DYNAMIC",
    maximumUnitPaise: 6000,
    frequency: "DAILY",
    startDate: new Date("2027-01-01"),
    ...overrides
  });
}

test("Valid subscription draft", async () => {
  const model = draft();
  await model.validate();
  assert.equal(model.status, "DRAFT");
  assert.equal(model.paymentMethod, "COD");
});

test("Unauthorized early activation blocked", async () => {
  await assert.rejects(draft({
    status: "ACTIVE"
  }).validate());
});

test("Unsupported payment method blocked", async () => {
  await assert.rejects(draft({
    paymentMethod: "UPI"
  }).validate());
});

test("Premature delivery scheduling blocked", async () => {
  await assert.rejects(draft({
    nextDeliveryAt: new Date("2027-01-02")
  }).validate());
});

test("Fixed Kitchen draft requires agreed price", async () => {
  await assert.rejects(draft({
    department: "Kitchen",
    pricingMode: "FIXED",
    maximumUnitPaise: null
  }).validate());
});

test("Valid fixed Kitchen draft", async () => {
  await draft({
    department: "Kitchen",
    pricingMode: "FIXED",
    agreedUnitPaise: 6000,
    maximumUnitPaise: null
  }).validate();
});

test("End date cannot precede start date", async () => {
  await assert.rejects(draft({
    endDate: new Date("2026-12-31")
  }).validate());
});

test("Unknown model fields rejected", () => {
  assert.throws(() => draft({
    paymentOverride: true
  }));
});
