const test = require("node:test");
const assert = require("node:assert/strict");

const {
  ALL_PERMISSIONS,
  getEffectivePermissions
} = require("../config/organizationPermissions");

function permissions(role, extra = [], mode = "DEFAULT") {
  return getEffectivePermissions({
    role,
    status: "ACTIVE",
    permissionMode: mode,
    permissions: extra
  });
}

test("Packing staff receives dedicated permissions", () => {
  assert.deepEqual(
    permissions("PACKING_STAFF").sort(),
    ["MANAGE_PACKING","VIEW_PACKING"]
  );
});

test("Legacy packing staff cannot access customer orders", () => {
  const result = permissions(
    "PACKING_STAFF",
    ["VIEW_ORDERS","MANAGE_ORDERS"]
  );

  assert(!result.includes("VIEW_ORDERS"));
  assert(!result.includes("MANAGE_ORDERS"));
});

test("Packing staff cannot receive unrelated custom permissions", () => {
  const result = permissions(
    "PACKING_STAFF",
    ALL_PERMISSIONS,
    "CUSTOM"
  );

  assert.deepEqual(
    result.sort(),
    ["MANAGE_PACKING","VIEW_PACKING"]
  );
});

test("Packing staff custom mode supports read-only access", () => {
  assert.deepEqual(
    permissions("PACKING_STAFF",["VIEW_PACKING"],"CUSTOM"),
    ["VIEW_PACKING"]
  );
});

test("Managers retain packing and order access", () => {
  for (const role of [
    "OWNER",
    "GENERAL_MANAGER",
    "STORE_MANAGER",
    "ORDER_MANAGER"
  ]) {
    const result = permissions(role);

    assert(result.includes("VIEW_PACKING"));
    assert(result.includes("MANAGE_PACKING"));
    assert(result.includes("VIEW_ORDERS"));
  }
});

test("Unrelated departments have no default packing access", () => {
  for (const role of [
    "ACCOUNTANT",
    "SALES_MANAGER",
    "PRODUCT_MANAGER",
    "INVENTORY_MANAGER",
    "CUSTOMER_SUPPORT",
    "DELIVERY_RIDER"
  ]) {
    const result = permissions(role);

    assert(!result.includes("VIEW_PACKING"));
    assert(!result.includes("MANAGE_PACKING"));
  }
});

test("Suspended packing staff has no access", () => {
  assert.deepEqual(
    getEffectivePermissions({
      role: "PACKING_STAFF",
      status: "SUSPENDED",
      permissions: ALL_PERMISSIONS
    }),
    []
  );
});

test("Frontend packing access requires dedicated permission", async () => {
  const {canAccessTab} = await import(
    "../../src/admin/utils/employeePermissions.mjs"
  );

  assert.equal(
    canAccessTab("packing",["VIEW_PACKING"]),
    true
  );

  assert.equal(
    canAccessTab("packing",["VIEW_ORDERS"]),
    false
  );

  assert.equal(
    canAccessTab("orders",["VIEW_PACKING","MANAGE_PACKING"]),
    false
  );
});
