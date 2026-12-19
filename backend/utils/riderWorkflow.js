"use strict";

const transitions = Object.freeze({
  ASSIGNED: Object.freeze(["ACCEPTED", "REJECTED"]),
  ACCEPTED: Object.freeze(["PICKED_UP"]),
  PICKED_UP: Object.freeze(["COMPLETED", "FAILED"]),
  REJECTED: Object.freeze([]),
  COMPLETED: Object.freeze([]),
  FAILED: Object.freeze([]),
  REVOKED: Object.freeze([]),
  UNASSIGNED: Object.freeze([])
});

function fail(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  throw error;
}

function resolveAssignmentStatus(order) {
  if (order.riderAssignmentStatus !== undefined &&
      order.riderAssignmentStatus !== null) {

    if (!Object.hasOwn(
      transitions,
      order.riderAssignmentStatus
    )) {
      fail("Invalid assignment status.", 409);
    }

    return order.riderAssignmentStatus;
  }

  if (!order.riderId) {
    return "UNASSIGNED";
  }

  switch (order.status) {
    case "Delivered":
      return "COMPLETED";

    case "Cancelled":
      return "REVOKED";

    case "Out for Delivery":
      return "PICKED_UP";

    case "Packed":
      return "ASSIGNED";

    default:
      return "UNASSIGNED";
  }
}

function validateRiderAction({
  order,
  actorId,
  role,
  nextStatus,
  reason = ""
}) {
  if (role !== "rider") {
    fail("Rider access required.", 403);
  }

  if (
    !order ||
    !actorId ||
    !order.riderId ||
    String(order.riderId) !== String(actorId)
  ) {
    fail("Delivery assignment unavailable.", 403);
  }

  if (
    ["Cancelled", "Delivered", "Awaiting Payment"]
      .includes(order.status)
  ) {
    fail("Order is not available for this action.", 409);
  }

  const currentStatus =
    resolveAssignmentStatus(order);

  if (!Object.hasOwn(transitions, nextStatus)) {
    fail("Invalid rider action.");
  }

  if (!transitions[currentStatus].includes(nextStatus)) {
    fail("Invalid assignment transition.", 409);
  }

  if (
    ["ACCEPTED", "REJECTED", "PICKED_UP"]
      .includes(nextStatus) &&
    order.status !== "Packed"
  ) {
    fail("Order must be packed.", 409);
  }

  if (
    ["COMPLETED", "FAILED"].includes(nextStatus) &&
    order.status !== "Out for Delivery"
  ) {
    fail("Delivery has not started.", 409);
  }

  if (typeof reason !== "string") {
    fail("Invalid reason.");
  }

  reason = reason.trim();

  if (reason.length > 300) {
    fail("Reason is too long.");
  }

  if (
    ["REJECTED", "FAILED"].includes(nextStatus) &&
    !reason
  ) {
    fail("Reason is required.");
  }

  return {
    currentStatus,
    nextStatus,
    reason
  };
}

module.exports = {
  resolveAssignmentStatus,
  validateRiderAction
};
