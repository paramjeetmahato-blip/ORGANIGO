"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  serializeRiderOrder
} = require("../utils/riderOrderPrivacy");

const order = {
  orderId: "TEST-001",
  riderId: "test-rider",
  status: "Packed",
  riderAssignmentStatus: "ASSIGNED",

  customer: {
    name: "Test Customer",
    phone: "TEST-PHONE",
    address: "TEST-ADDRESS"
  },

  location: {
    latitude: 22.55,
    longitude: 85.80
  },

  store: {
    name: "Testing Store",
    address: "Store Address"
  },

  items: [
    {
      name: "Apple",
      quantity: 2,
      unit: "kg",
      price: 100
    }
  ],

  total: 200,
  paymentReference: "PRIVATE-REFERENCE",
  refundKey: "PRIVATE-KEY",
  userId: "PRIVATE-USER",
  paymentMethod: "Cash on Delivery"
};

test("Assigned rider cannot see customer information", () => {
  const result = serializeRiderOrder(order);

  assert.equal(result.customer, undefined);
  assert.equal(result.location, undefined);
  assert.equal(result.total, undefined);
  assert.equal(result.items.length, 0);
});

test("Accepted rider sees packing items only", () => {
  const result = serializeRiderOrder({
    ...order,
    riderAssignmentStatus: "ACCEPTED"
  });

  assert.equal(result.items.length, 1);
  assert.equal(result.customer, undefined);
  assert.equal(result.location, undefined);
  assert.equal(result.items[0].price, undefined);
});

test("Picked-up rider sees delivery information", () => {
  const result = serializeRiderOrder({
    ...order,
    status: "Out for Delivery",
    riderAssignmentStatus: "PICKED_UP"
  });

  assert.equal(result.customer.phone, "TEST-PHONE");
  assert.equal(result.location.latitude, 22.55);
  assert.equal(result.total, 200);
});

test("Completed delivery hides personal information", () => {
  const result = serializeRiderOrder({
    ...order,
    status: "Delivered",
    riderAssignmentStatus: "COMPLETED"
  });

  assert.equal(result.customer, undefined);
  assert.equal(result.location, undefined);
  assert.equal(result.store.address, undefined);
});

for (const status of [
  "REJECTED",
  "REVOKED",
  "FAILED",
  "UNASSIGNED"
]) {
  test(status + " assignment is excluded", () => {
    assert.equal(
      serializeRiderOrder({
        ...order,
        riderAssignmentStatus: status
      }),
      null
    );
  });
}

test("Cancelled order is excluded", () => {
  assert.equal(
    serializeRiderOrder({
      ...order,
      status: "Cancelled"
    }),
    null
  );
});

test("Private financial references never exposed", () => {
  const result = serializeRiderOrder({
    ...order,
    status: "Out for Delivery",
    riderAssignmentStatus: "PICKED_UP"
  });

  assert.equal(result.paymentReference, undefined);
  assert.equal(result.refundKey, undefined);
  assert.equal(result.userId, undefined);
});

test("Legacy active delivery remains compatible", () => {
  const result = serializeRiderOrder({
    ...order,
    status: "Out for Delivery",
    riderAssignmentStatus: undefined
  });

  assert.equal(
    result.riderAssignmentStatus,
    "PICKED_UP"
  );
});

test("Inconsistent assignment is excluded", () => {
  assert.equal(
    serializeRiderOrder({
      ...order,
      riderAssignmentStatus: "PICKED_UP"
    }),
    null
  );
});

test("Unknown assignment status fails closed", () => {
  assert.equal(
    serializeRiderOrder({
      ...order,
      riderAssignmentStatus: "INVALID"
    }),
    null
  );
});
