const test = require("node:test");
const assert = require("node:assert/strict");

const {
  MANAGEMENT_MODES,
  isValidManagementMode,
  normalizeManagementMode
} = require("../config/storeManagement");

const {
  getEffectivePermissions
} = require("../config/organizationPermissions");

const Branch = require("../models/Branch");

test("All three management modes are supported",()=>{
  assert.deepEqual(MANAGEMENT_MODES,[
    "SINGLE_PERSON",
    "TEAM",
    "DEPARTMENT"
  ]);

  for (const mode of MANAGEMENT_MODES) {
    assert.equal(isValidManagementMode(mode),true);
  }
});

test("Invalid management modes are rejected",()=>{
  for (const mode of [
    null,undefined,"OWNER","ADMIN","INVALID",{},[]
  ]) {
    assert.equal(isValidManagementMode(mode),false);
  }
});

test("Legacy stores default to team management",()=>{
  assert.equal(normalizeManagementMode(undefined),"TEAM");
  assert.equal(new Branch().managementMode,"TEAM");
});

test("Branch schema rejects invalid management mode",async()=>{
  const branch = new Branch({
    managementMode:"INVALID"
  });

  await assert.rejects(
    () => branch.validate(),
    error => {
      assert.equal(error.name,"ValidationError");
      assert.ok(error.errors?.managementMode);
      return true;
    }
  );
});

test("Management mode never grants employee permissions",()=>{
  for (const managementMode of MANAGEMENT_MODES) {
    const permissions = getEffectivePermissions({
      role:"PACKING_STAFF",
      status:"ACTIVE",
      permissionMode:"DEFAULT",
      managementMode
    });

    assert.deepEqual(permissions,[
      "VIEW_PACKING",
      "MANAGE_PACKING"
    ]);
  }
});

test("Suspended employee remains unauthorized in every mode",()=>{
  for (const managementMode of MANAGEMENT_MODES) {
    assert.deepEqual(getEffectivePermissions({
      role:"STORE_MANAGER",
      status:"SUSPENDED",
      managementMode
    }),[]);
  }
});

test("Frontend labels match backend management modes",async()=>{
  const {
    managementModes,
    managementModeLabel
  } = await import(
    "../../src/admin/utils/storeManagement.mjs"
  );

  assert.deepEqual(
    managementModes.map(item=>item.value),
    MANAGEMENT_MODES
  );

  assert.equal(
    managementModeLabel(undefined),
    "Team Management"
  );
});
