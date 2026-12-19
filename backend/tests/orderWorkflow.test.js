const test = require("node:test");
const assert = require("node:assert/strict");

const {
  validateTransition
} = require("../utils/orderWorkflow");

const cases = [
  ["Order Placed", "Confirmed", "admin", true],
  ["Confirmed", "Packed", "admin", true],
  ["Packed", "Out for Delivery", "rider", true],
  ["Out for Delivery", "Delivered", "rider", true],
  ["Order Placed", "Cancelled", "customer", true],
  ["Confirmed", "Cancelled", "customer", true],
  ["Packed", "Cancelled", "admin", true],
  ["Order Placed", "Delivered", "admin", false],
  ["Confirmed", "Delivered", "superadmin", false],
  ["Order Placed", "Packed", "admin", false],
  ["Packed", "Delivered", "rider", false],
  ["Delivered", "Confirmed", "admin", false],
  ["Cancelled", "Confirmed", "admin", false],
  ["Packed", "Cancelled", "customer", false],
  ["Out for Delivery", "Cancelled", "admin", false],
  ["Awaiting Payment", "Confirmed", "admin", false],
  ["Confirmed", "Packed", "customer", false],
  ["Confirmed", "Packed", "rider", false]
];

for (const [currentStatus, nextStatus, role, allowed] of cases) {
  test(`${role}: ${currentStatus} -> ${nextStatus}`, () => {
    const input = {
      currentStatus,
      nextStatus,
      role,
      riderAssigned: true
    };

    if (allowed) {
      assert.equal(validateTransition(input), true);
    } else {
      assert.throws(() => validateTransition(input));
    }
  });
}

test("delivery requires assigned rider", () => {
  assert.throws(() => validateTransition({
    currentStatus: "Packed",
    nextStatus: "Out for Delivery",
    role: "rider"
  }));
});

test("online payment must be verified", () => {
  assert.throws(() => validateTransition({
    currentStatus: "Order Placed",
    nextStatus: "Confirmed",
    role: "admin",
    onlinePayment: true
  }));
});

test("verified online order can be confirmed", () => {
  assert.equal(validateTransition({
    currentStatus: "Order Placed",
    nextStatus: "Confirmed",
    role: "admin",
    onlinePayment: true,
    paymentVerified: true
  }), true);
});

test("paid order requires separate cancellation process", () => {
  assert.throws(() => validateTransition({
    currentStatus: "Confirmed",
    nextStatus: "Cancelled",
    role: "admin",
    onlinePayment: true,
    paymentVerified: true
  }));
});

test("unknown role is rejected", () => {
  assert.throws(() => validateTransition({
    currentStatus: "Order Placed",
    nextStatus: "Confirmed",
    role: "unknown"
  }));
});
