const test = require("node:test");
const assert = require("node:assert/strict");

const {
  validateEmployeeAction
} = require("../utils/orderWorkflow");

const cases = [
  ["Confirmed", "MANAGE_ORDERS"],
  ["Packed", "MANAGE_PACKING"],
  ["Cancelled", "MANAGE_ORDERS"],
  ["Assign Rider", "MANAGE_DELIVERY"],
  ["Manage Payment", "MANAGE_ACCOUNTS"],
  ["Request Refund", "MANAGE_ACCOUNTS"]
];

for (const [action, permission] of cases) {
  test(action + ": correct permission", () => {
    assert.equal(validateEmployeeAction({
      role: "admin",
      action,
      permissions: [permission]
    }), true);
  });

  test(action + ": missing permission", () => {
    assert.throws(() => validateEmployeeAction({
      role: "admin",
      action,
      permissions: []
    }), {status: 403});
  });
}

test("Packing staff cannot confirm orders", () => {
  assert.throws(() => validateEmployeeAction({
    role: "admin",
    action: "Confirmed",
    permissions: ["MANAGE_PACKING"]
  }), {status: 403});
});

test("Order manager cannot manage payments", () => {
  assert.throws(() => validateEmployeeAction({
    role: "admin",
    action: "Manage Payment",
    permissions: ["MANAGE_ORDERS"]
  }), {status: 403});
});

test("Customer cannot perform employee actions", () => {
  assert.throws(() => validateEmployeeAction({
    role: "customer",
    action: "Confirmed",
    permissions: ["MANAGE_ORDERS"]
  }), {status: 403});
});

test("Rider cannot approve refunds", () => {
  assert.throws(() => validateEmployeeAction({
    role: "rider",
    action: "Request Refund",
    permissions: ["MANAGE_ACCOUNTS"]
  }), {status: 403});
});

test("Superadmin can perform recognized employee action", () => {
  assert.equal(validateEmployeeAction({
    role: "superadmin",
    action: "Confirmed"
  }), true);
});

test("Unknown action rejected for superadmin", () => {
  assert.throws(() => validateEmployeeAction({
    role: "superadmin",
    action: "Unknown"
  }), {status: 400});
});
