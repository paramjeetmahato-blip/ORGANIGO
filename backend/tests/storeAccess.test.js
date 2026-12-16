const test = require("node:test");
const assert = require("node:assert/strict");

const {
  sameStore,
  getAuthorizedStores,
} = require("../middleware/storeAccess");

const organizationId = "111111111111111111111111";
const branchId = "222222222222222222222222";
const otherBranch = "333333333333333333333333";

const order = {
  store: { organizationId, branchId },
};

test("Same store rider is accepted", () => {
  assert.equal(
    sameStore(order, { organizationId, branchId }),
    true
  );
});

test("Cross-store rider is rejected", () => {
  assert.equal(
    sameStore(order, {
      organizationId,
      branchId: otherBranch,
    }),
    false
  );
});

test("Cross-organization rider is rejected", () => {
  assert.equal(
    sameStore(order, {
      organizationId: otherBranch,
      branchId,
    }),
    false
  );
});

test("Unmapped legacy order is rejected", () => {
  assert.equal(
    sameStore({}, { organizationId, branchId }),
    false
  );
});

test("Missing rider profile is rejected", () => {
  assert.equal(sameStore(order, null), false);
});

test("Customer cannot access store management", async () => {
  await assert.rejects(
    getAuthorizedStores(
      { userId: branchId, role: "customer" },
      "MANAGE_DELIVERY"
    ),
    error => error.status === 403
  );
});

test("Super Admin cannot bypass operational access", async () => {
  await assert.rejects(
    getAuthorizedStores(
      { userId: branchId, role: "superadmin" },
      "MANAGE_DELIVERY"
    ),
    error => error.status === 403
  );
});
