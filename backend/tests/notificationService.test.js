const test = require("node:test");
const assert = require("node:assert/strict");

const {
  validateNotification
} = require("../utils/notificationService");

const valid = {
  recipientId: "111111111111111111111111",
  organizationId: "222222222222222222222222",
  branchId: "333333333333333333333333",
  category: "ORDER",
  priority: "HIGH",
  title: "New order",
  message: "A new order has been received.",
  eventKey: "ORDER:TEST:CREATED"
};

test("Valid notification accepted", () => {
  assert.equal(validateNotification(valid).category, "ORDER");
});

test("Invalid recipient rejected", () => {
  assert.throws(() => validateNotification({
    ...valid, recipientId: "invalid"
  }));
});

test("Invalid organization rejected", () => {
  assert.throws(() => validateNotification({
    ...valid, organizationId: "invalid"
  }));
});

test("Invalid branch rejected", () => {
  assert.throws(() => validateNotification({
    ...valid, branchId: "invalid"
  }));
});

test("Branch without organization rejected", () => {
  assert.throws(() => validateNotification({
    ...valid, organizationId: null
  }));
});

test("Invalid category rejected", () => {
  assert.throws(() => validateNotification({
    ...valid, category: "UNKNOWN"
  }));
});

test("Invalid priority rejected", () => {
  assert.throws(() => validateNotification({
    ...valid, priority: "UNKNOWN"
  }));
});

test("Empty title rejected", () => {
  assert.throws(() => validateNotification({
    ...valid, title: " "
  }));
});

test("Oversized message rejected", () => {
  assert.throws(() => validateNotification({
    ...valid, message: "A".repeat(501)
  }));
});

test("Empty event key rejected", () => {
  assert.throws(() => validateNotification({
    ...valid, eventKey: ""
  }));
});

test("Default priority applied", () => {
  assert.equal(validateNotification({
    ...valid, priority: undefined
  }).priority, "MEDIUM");
});

test("Unauthorized fields discarded", () => {
  const result = validateNotification({
    ...valid,
    readAt: new Date(),
    archivedAt: new Date(),
    role: "superadmin"
  });

  assert.equal(result.readAt, undefined);
  assert.equal(result.archivedAt, undefined);
  assert.equal(result.role, undefined);
});

test("Notification text trimmed", () => {
  assert.equal(validateNotification({
    ...valid, title: "  New order  "
  }).title, "New order");
});
