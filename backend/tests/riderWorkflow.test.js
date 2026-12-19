"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  resolveAssignmentStatus,
  validateRiderAction
} = require("../utils/riderWorkflow");

function action(overrides = {}) {
  return validateRiderAction({
    order: {
      riderId: "rider-1",
      status: "Packed",
      riderAssignmentStatus: "ASSIGNED"
    },
    actorId: "rider-1",
    role: "rider",
    nextStatus: "ACCEPTED",
    ...overrides
  });
}

test("Assigned rider can accept", () => {
  assert.equal(action().nextStatus, "ACCEPTED");
});

test("Assigned rider can reject with reason", () => {
  assert.equal(
    action({
      nextStatus: "REJECTED",
      reason: "Vehicle unavailable"
    }).nextStatus,
    "REJECTED"
  );
});

test("Reject without reason is blocked", () => {
  assert.throws(() =>
    action({ nextStatus: "REJECTED" })
  );
});

test("Different rider cannot accept", () => {
  assert.throws(
    () => action({ actorId: "rider-2" }),
    { status: 403 }
  );
});

test("Customer cannot accept delivery", () => {
  assert.throws(
    () => action({ role: "customer" }),
    { status: 403 }
  );
});

test("Pickup before acceptance is blocked", () => {
  assert.throws(
    () => action({ nextStatus: "PICKED_UP" }),
    { status: 409 }
  );
});

test("Accepted rider can confirm pickup", () => {
  assert.equal(
    action({
      order: {
        riderId: "rider-1",
        status: "Packed",
        riderAssignmentStatus: "ACCEPTED"
      },
      nextStatus: "PICKED_UP"
    }).nextStatus,
    "PICKED_UP"
  );
});

test("Duplicate acceptance is blocked", () => {
  assert.throws(
    () => action({
      order: {
        riderId: "rider-1",
        status: "Packed",
        riderAssignmentStatus: "ACCEPTED"
      }
    }),
    { status: 409 }
  );
});

test("Cancelled order cannot be accepted", () => {
  assert.throws(
    () => action({
      order: {
        riderId: "rider-1",
        status: "Cancelled"
      }
    }),
    { status: 409 }
  );
});

test("Legacy packed assignment is recognized", () => {
  assert.equal(
    resolveAssignmentStatus({
      riderId: "rider-1",
      status: "Packed"
    }),
    "ASSIGNED"
  );
});

test("Legacy active delivery is recognized", () => {
  assert.equal(
    resolveAssignmentStatus({
      riderId: "rider-1",
      status: "Out for Delivery"
    }),
    "PICKED_UP"
  );
});

test("Unassigned order is recognized", () => {
  assert.equal(
    resolveAssignmentStatus({
      status: "Packed"
    }),
    "UNASSIGNED"
  );
});

test("Invalid reason object is rejected", () => {
  assert.throws(() =>
    action({
      nextStatus: "REJECTED",
      reason: { invalid: true }
    })
  );
});

test("Oversized reason is rejected", () => {
  assert.throws(() =>
    action({
      nextStatus: "REJECTED",
      reason: "x".repeat(301)
    })
  );
});

test("Unknown action is rejected", () => {
  assert.throws(() =>
    action({ nextStatus: "INVALID" })
  );
});

test("Delivery cannot complete before pickup", () => {
  assert.throws(
    () => action({ nextStatus: "COMPLETED" }),
    { status: 409 }
  );
});
