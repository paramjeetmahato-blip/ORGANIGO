const test = require("node:test");
const assert = require("node:assert/strict");

const {
  DEFAULT_RATES,
  calculateEarnings,
} = require("../config/riderEarnings");

test("Base delivery earning", () => {
  assert.equal(
    calculateEarnings({
      distanceMeters: 1500
    }).totalPaise,
    2000
  );
});

test("Additional distance earning", () => {
  assert.equal(
    calculateEarnings({
      distanceMeters: 5000
    }).totalPaise,
    3500
  );
});

test("Fractional distance earning", () => {
  assert.equal(
    calculateEarnings({
      distanceMeters: 2500
    }).totalPaise,
    2250
  );
});

test("Customer tip and incentive", () => {
  assert.equal(
    calculateEarnings({
      distanceMeters: 5000,
      tipPaise: 1000,
      incentivePaise: 500
    }).totalPaise,
    5000
  );
});

test("Reject invalid distance", () => {
  assert.throws(() =>
    calculateEarnings({
      distanceMeters: -1000
    })
  );
});

test("Reject invalid tip", () => {
  assert.throws(() =>
    calculateEarnings({
      distanceMeters: 2000,
      tipPaise: -100
    })
  );
});

test("Reject invalid earning rates", () => {
  assert.throws(() =>
    calculateEarnings({
      distanceMeters: 2000,
      rates: {
        ...DEFAULT_RATES,
        basePaise: -2000
      }
    })
  );
});
