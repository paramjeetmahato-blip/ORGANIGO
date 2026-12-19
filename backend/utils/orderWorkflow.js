"use strict";

const transitions = Object.freeze({
  "Order Placed": Object.freeze([
    "Confirmed",
    "Cancelled"
  ]),
  "Confirmed": Object.freeze([
    "Packed",
    "Cancelled"
  ]),
  "Packed": Object.freeze([
    "Out for Delivery",
    "Cancelled"
  ]),
  "Out for Delivery": Object.freeze([
    "Delivered"
  ]),
  "Delivered": Object.freeze([]),
  "Cancelled": Object.freeze([]),
  "Awaiting Payment": Object.freeze([])
});

const roleActions = Object.freeze({
  admin: Object.freeze([
    "Confirmed",
    "Packed",
    "Cancelled"
  ]),
  superadmin: Object.freeze([
    "Confirmed",
    "Packed",
    "Cancelled"
  ]),
  rider: Object.freeze([
    "Out for Delivery",
    "Delivered"
  ]),
  customer: Object.freeze([
    "Cancelled"
  ])
});

function fail(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  throw error;
}

function validateTransition({
  currentStatus,
  nextStatus,
  role,
  riderAssigned = false,
  onlinePayment = false,
  paymentVerified = false
} = {}) {
  if (!Object.hasOwn(transitions, currentStatus) ||
      !Object.hasOwn(transitions, nextStatus)) {
    fail("Invalid order status.");
  }

  if (!Object.hasOwn(roleActions, role) ||
      !roleActions[role].includes(nextStatus)) {
    fail("You cannot perform this order action.", 403);
  }

  if (!transitions[currentStatus].includes(nextStatus)) {
    fail("Invalid order status transition.", 409);
  }

  if (role === "customer" &&
      !["Order Placed", "Confirmed"].includes(currentStatus)) {
    fail("This order cannot be cancelled directly.", 409);
  }

  if (onlinePayment && nextStatus === "Cancelled") {
    fail("Use the verified payment cancellation process.", 409);
  }

  if (onlinePayment && !paymentVerified) {
    fail("Payment verification is required.", 409);
  }

  if (
    ["Out for Delivery", "Delivered"].includes(nextStatus) &&
    riderAssigned !== true
  ) {
    fail("An assigned rider is required.", 409);
  }

  return true;
}


const employeePermissions = Object.freeze({
  "Confirmed": "MANAGE_ORDERS",
  "Packed": "MANAGE_PACKING",
  "Cancelled": "MANAGE_ORDERS",
  "Assign Rider": "MANAGE_DELIVERY",
  "Manage Payment": "MANAGE_ACCOUNTS",
  "Request Refund": "MANAGE_ACCOUNTS"
});

function validateEmployeeAction({
  role,
  action,
  permissions = []
} = {}) {
  if (!Object.hasOwn(employeePermissions, action)) {
    fail("Invalid employee action.");
  }

  if (role === "superadmin") {
    return true;
  }

  if (role !== "admin") {
    fail("Employee access required.", 403);
  }

  if (
    !Array.isArray(permissions) ||
    !permissions.includes(employeePermissions[action])
  ) {
    fail("Required employee permission is missing.", 403);
  }

  return true;
}

module.exports = {
  validateTransition,
  validateEmployeeAction
};
