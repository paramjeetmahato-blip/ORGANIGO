"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const Order = require("../models/Order");
const Rider = require("../models/RiderProfile");
const router = require("../routes/Order");

const handler = router.stack.find(
  layer => layer.route?.path === "/rider/:orderId/location"
).route.stack.at(-1).handle;

const userId = "a".repeat(24);

const store = {
  organizationId: "b".repeat(24),
  branchId: "c".repeat(24)
};

async function request(t, options = {}) {
  const body = {
    latitude: 22.5504,
    longitude: 85.8025,
    accuracy: 15,
    capturedAt: Date.now(),
    ...options.body
  };

  const order = {
    orderId: "GPS-TEST",
    _id: "d".repeat(24),
    __v: 7,
    riderId: userId,
    store,
    status: "Out for Delivery",
    riderAssignmentStatus: "PICKED_UP",
    paymentMethod: "Cash on Delivery",
    ...options.order
  };

  let query;
  let profileQuery;
  let write;

  t.mock.method(Order, "findOne", async filter => {
    query = filter;
    return options.missingOrder ? null : order;
  });

  t.mock.method(Rider, "findOne", async filter => {
    profileQuery = filter;
    return options.missingProfile
      ? null
      : { ...store, ...options.profile };
  });

  t.mock.method(Order, "updateOne", async (filter, update) => {
    write = { filter, update };

    return {
      modifiedCount: options.modifiedCount ?? 1
    };
  });

  const res = {
    set() {},
    status(code) {
      this.code = code;
      return this;
    },
    json(data) {
      this.data = data;
      return this;
    }
  };

  await handler({
    body,
    user: { userId, role: "rider" },
    params: { orderId: "GPS-TEST" }
  }, res);

  return { res, query, profileQuery, write };
}

test("Valid GPS update is accepted", async t => {
  const result = await request(t);

  assert.equal(result.res.code, 200);
  assert.equal(result.query.riderId, userId);
  assert.equal(result.query.orderId, "GPS-TEST");
  assert.equal(result.profileQuery.accountStatus, "ACTIVE");

  assert.equal(result.write.filter.riderId, userId);
  assert.equal(result.write.filter.status, "Out for Delivery");
  assert.equal(result.write.filter.__v, 7);
  assert.equal(result.write.filter["store.branchId"], store.branchId);
  assert.equal(result.write.filter["store.organizationId"], store.organizationId);

  assert.equal(result.write.update.$set.riderLocation.latitude, 22.5504);
  assert.equal(result.write.update.$set.riderLocation.longitude, 85.8025);
  assert.equal(result.write.update.$inc.__v, 1);
});

const blocked = [
  ["Missing or unassigned order", { missingOrder: true }, 404],
  ["Inactive or missing rider", { missingProfile: true }, 403],
  ["Different branch", {
    profile: { branchId: "e".repeat(24) }
  }, 403],
  ["Different organization", {
    profile: { organizationId: "e".repeat(24) }
  }, 403],
  ["Invalid latitude", { body: { latitude: 91 } }, 400],
  ["Invalid longitude", { body: { longitude: 181 } }, 400],
  ["String coordinate", { body: { latitude: "22.55" } }, 400],
  ["Null coordinate", { body: { latitude: null } }, 400],
  ["Infinite coordinate", { body: { longitude: Infinity } }, 400],
  ["NaN coordinate", { body: { latitude: NaN } }, 400],
  ["Invalid accuracy", { body: { accuracy: -1 } }, 400],
  ["Poor accuracy", { body: { accuracy: 101 } }, 400],
  ["String accuracy", { body: { accuracy: "15" } }, 400],
  ["Expired timestamp", {
    body: { capturedAt: Date.now() - 120000 }
  }, 400],
  ["Future timestamp", {
    body: { capturedAt: Date.now() + 60000 }
  }, 400],
  ["Delivered order", {
    order: { status: "Delivered" }
  }, 409],
  ["Cancelled order", {
    order: { status: "Cancelled" }
  }, 409],
  ["Pickup not confirmed", {
    order: { riderAssignmentStatus: "ACCEPTED" }
  }, 409],
  ["Revoked assignment", {
    order: { riderAssignmentStatus: "REVOKED" }
  }, 409],
  ["Frequent GPS update", {
    order: { riderLocation: { updatedAt: new Date() } }
  }, 429]
];

for (const [name, options, code] of blocked) {
  test("GPS blocks " + name, async t => {
    const { res, write } = await request(t, options);

    assert.equal(res.code, code);
    assert.equal(write, undefined);
  });
}

test("Concurrent order modification is rejected", async t => {
  const { res } = await request(t, { modifiedCount: 0 });
  assert.equal(res.code, 409);
});
