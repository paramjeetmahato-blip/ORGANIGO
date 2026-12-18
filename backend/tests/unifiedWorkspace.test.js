const test = require("node:test");
const assert = require("node:assert/strict");

const {
  ALL_PERMISSIONS,
  getEffectivePermissions
} = require("../config/organizationPermissions");

const helpers = () => import(
  "../../src/admin/utils/workspaceAccess.mjs"
);

const preset = () => import(
  "../../src/admin/utils/fullStoreAccess.mjs"
);

test("Full Store Access contains valid operational permissions",async()=>{
  const {FULL_STORE_ACCESS} = await preset();

  assert.equal(FULL_STORE_ACCESS.length,16);

  assert.ok(FULL_STORE_ACCESS.every(
    permission=>ALL_PERMISSIONS.includes(permission)
  ));
});

test("Full Store Access excludes administrative escalation",async()=>{
  const {FULL_STORE_ACCESS} = await preset();

  for (const permission of [
    "MANAGE_ORGANIZATION",
    "MANAGE_BRANCHES",
    "MANAGE_EMPLOYEES"
  ]) {
    assert.equal(
      FULL_STORE_ACCESS.includes(permission),false
    );
  }
});

test("Preset only selects available permissions",async()=>{
  const {fullStorePermissions} = await preset();

  assert.deepEqual(
    fullStorePermissions([
      "VIEW_ORDERS",
      "MANAGE_ORGANIZATION"
    ]),
    ["VIEW_ORDERS"]
  );
});

test("Small store manager can access operational departments",async()=>{
  const {FULL_STORE_ACCESS} = await preset();
  const {workspaceAccess,showOperations} = await helpers();

  const permissions = getEffectivePermissions({
    role:"STORE_MANAGER",
    status:"ACTIVE",
    permissionMode:"CUSTOM",
    permissions:FULL_STORE_ACCESS
  });

  assert.ok(Object.values(
    workspaceAccess(permissions)
  ).every(Boolean));

  assert.equal(
    showOperations("SINGLE_PERSON",permissions),true
  );
});

test("Single Person mode does not grant access",async()=>{
  const {workspaceAccess,showOperations} = await helpers();

  assert.ok(Object.values(
    workspaceAccess([])
  ).every(value=>value===false));

  assert.equal(
    showOperations("SINGLE_PERSON",[]),false
  );
});

test("Packing-only workspace cannot access financial or order records",async()=>{
  const {workspaceAccess} = await helpers();

  const access = workspaceAccess([
    "VIEW_PACKING",
    "MANAGE_PACKING"
  ]);

  assert.equal(access.packing,true);
  assert.equal(access.orders,false);
  assert.equal(access.accounts,false);
  assert.equal(access.payments,false);
  assert.equal(access.stockOverview,false);
});

test("Accountant workspace excludes unauthorized order data",async()=>{
  const {workspaceAccess} = await helpers();

  const access = workspaceAccess([
    "VIEW_ACCOUNTS",
    "MANAGE_ACCOUNTS"
  ]);

  assert.equal(access.accounts,true);
  assert.equal(access.orders,false);
  assert.equal(access.payments,false);
  assert.equal(access.inventory,false);
});

test("Read-only inventory cannot request management-only overview",async()=>{
  const {workspaceAccess} = await helpers();

  const access = workspaceAccess([
    "VIEW_PRODUCTS",
    "VIEW_INVENTORY"
  ]);

  assert.equal(access.inventory,true);
  assert.equal(access.stockOverview,false);
  assert.equal(access.add,false);
});

test("Suspended manager receives no operational permissions",async()=>{
  const {FULL_STORE_ACCESS} = await preset();
  const {workspaceAccess} = await helpers();

  const permissions = getEffectivePermissions({
    role:"STORE_MANAGER",
    status:"SUSPENDED",
    permissionMode:"CUSTOM",
    permissions:FULL_STORE_ACCESS
  });

  assert.ok(Object.values(
    workspaceAccess(permissions)
  ).every(value=>value===false));
});

test("Team and Department modes preserve existing dashboard rules",async()=>{
  const {showOperations} = await helpers();

  for (const mode of ["TEAM","DEPARTMENT",undefined]) {
    assert.equal(showOperations(mode,["VIEW_PACKING"]),false);
  }
});
