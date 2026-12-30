
const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");

const City = require("../models/City");
const CityMembership = require("../models/CityMembership");
const Branch = require("../models/Branch");
const Organization = require("../models/Organization");
const OrganizationMember = require("../models/OrganizationMember");

const {
  getAuthorizedStores,
  assertStoreAccess
} = require("../middleware/storeAccess");

test("City store authorization security", async t => {
  const uri = process.env.COMMERCE_TEST_URI;

  assert.ok(
    /^mongodb:\/\/127\.0\.0\.1:\d+\/\?replicaSet=[a-zA-Z0-9_-]+$/.test(uri || ""),
    "Isolated database required"
  );

  await mongoose.connect(uri, {
    dbName: "city_store_access_test"
  });

  t.after(async () => mongoose.disconnect());

  const ownerId = new mongoose.Types.ObjectId();
  const managerId = new mongoose.Types.ObjectId();
  const organizationId = new mongoose.Types.ObjectId();

  const manager = {
    userId: String(managerId),
    role: "admin",
    portal: "operations"
  };

  const cities = await City.create(
    ["Chaibasa", "Ranchi", "Jamshedpur"].map(name => ({
      cityCode: name.toUpperCase(),
      cityName: name,
      district: name,
      state: "Jharkhand",
      status: "ACTIVE",
      createdBy: ownerId
    }))
  );

  const [chaibasa, ranchi, jamshedpur] = cities;

  await Organization.collection.insertOne({
    _id: organizationId,
    isActive: true,
    approvalStatus: "APPROVED"
  });

  const member = await OrganizationMember.create({
    organizationId,
    userId: managerId,
    role: "GENERAL_MANAGER",
    accessScope: "ALL_BRANCHES",
    status: "ACTIVE"
  });

  const cityMember = await CityMembership.create({
    cityId: chaibasa._id,
    userId: managerId,
    role: "OPERATIONS_MANAGER",
    status: "ACTIVE",
    assignedBy: ownerId
  });

  async function makeBranch(code, cityId, extra = {}) {
    return Branch.create({
      organizationId,
      branchCode: code,
      branchName: code,
      branchType: "OWN",
      cityId,
      isActive: true,
      ...extra
    });
  }

  const own = await makeBranch("CHAIBASA_OWN", chaibasa._id);
  const other = await makeBranch("RANCHI_OWN", ranchi._id);
  const third = await makeBranch("JAMSHEDPUR_OWN", jamshedpur._id);

  const partner = await makeBranch(
    "CHAIBASA_PARTNER", chaibasa._id,
    {branchType:"PARTNER"}
  );

  const franchise = await makeBranch(
    "CHAIBASA_FRANCHISE", chaibasa._id,
    {branchType:"FRANCHISE"}
  );

  const unassigned = await makeBranch("UNASSIGNED", null);

  await makeBranch("INACTIVE", chaibasa._id, {
    isActive:false
  });

  const permission = "VIEW_ORDERS";

  const stores = user =>
    getAuthorizedStores(user, permission);

  const deny = branch =>
    assert.rejects(
      assertStoreAccess(manager, String(branch._id), permission),
      error => error.status === 403
    );

  await t.test("Only assigned city company store returned", async () => {
    const result = await stores(manager);

    assert.deepEqual(
      result.map(item => String(item._id)),
      [String(own._id)]
    );
  });

  await t.test("Own city branch allowed", async () => {
    const result = await assertStoreAccess(
      manager, String(own._id), permission
    );

    assert.equal(String(result._id), String(own._id));
  });

  await t.test("Ranchi access denied", async () => {
    await deny(other);
  });

  await t.test("Jamshedpur access denied", async () => {
    await deny(third);
  });

  await t.test("Partner direct access denied", async () => {
    await deny(partner);
  });

  await t.test("Franchise direct access denied", async () => {
    await deny(franchise);
  });

  await t.test("Unassigned branch denied", async () => {
    await deny(unassigned);
  });

  await t.test("Wrong portal denied", async () => {
    assert.deepEqual(
      await stores({...manager,portal:"partner"}),
      []
    );

    assert.deepEqual(
      await stores({...manager,portal:"franchise"}),
      []
    );
  });

  await t.test("Missing action permission denied", async () => {
    assert.deepEqual(
      await getAuthorizedStores(manager,"SEND_PUSH"),
      []
    );
  });

  await t.test("Suspended city membership denies access", async () => {
    await CityMembership.updateOne(
      {_id:cityMember._id},
      {$set:{status:"SUSPENDED"}}
    );

    assert.deepEqual(await stores(manager), []);

    await CityMembership.updateOne(
      {_id:cityMember._id},
      {$set:{status:"ACTIVE"}}
    );
  });

  await t.test("Suspended city denies access", async () => {
    await City.updateOne(
      {_id:chaibasa._id},
      {$set:{status:"SUSPENDED"}}
    );

    assert.deepEqual(await stores(manager), []);

    await City.updateOne(
      {_id:chaibasa._id},
      {$set:{status:"ACTIVE"}}
    );
  });


  // CITY_ORGANIZATION_TESTS_V1

  const {
    organizationAuth,
    requirePermission
  } = require("../middleware/organizationAuth");

  async function checkOrganization(
    branch,
    user = manager,
    permission = "MANAGE_BRANCHES"
  ) {
    const req = {
      user,
      params: {
        organizationId: String(organizationId),
        ...(branch ? {
          branchId: String(branch._id)
        } : {})
      }
    };

    let status = 200;
    let allowed = false;

    const res = {
      status(code) {
        status = code;
        return this;
      },
      json() {
        return this;
      }
    };

    await organizationAuth(req, res, () => {
      requirePermission(permission)(
        req, res, () => { allowed = true; }
      );
    });

    return {status, allowed};
  }

  await t.test("Organization own city access allowed", async () => {
    assert.deepEqual(
      await checkOrganization(own),
      {status:200, allowed:true}
    );
  });

  await t.test("Organization cross-city access denied", async () => {
    for (const branch of [other, third]) {
      assert.deepEqual(
        await checkOrganization(branch),
        {status:403, allowed:false}
      );
    }
  });

  await t.test("Organization partner and franchise denied", async () => {
    for (const branch of [partner, franchise]) {
      assert.deepEqual(
        await checkOrganization(branch),
        {status:403, allowed:false}
      );
    }
  });

  await t.test("Organization-wide manager access denied", async () => {
    assert.deepEqual(
      await checkOrganization(null),
      {status:403, allowed:false}
    );
  });

  await t.test("Organization unassigned branch denied", async () => {
    assert.deepEqual(
      await checkOrganization(unassigned),
      {status:403, allowed:false}
    );
  });

  await t.test("Organization wrong portal denied", async () => {
    assert.deepEqual(
      await checkOrganization(own, {
        ...manager,
        portal:"partner"
      }),
      {status:403, allowed:false}
    );
  });

  await t.test("Organization permission remains mandatory", async () => {
    assert.deepEqual(
      await checkOrganization(own, manager, "SEND_PUSH"),
      {status:403, allowed:false}
    );
  });

  await t.test("Organization suspended manager denied", async () => {
    await CityMembership.updateOne(
      {_id:cityMember._id},
      {$set:{status:"SUSPENDED"}}
    );

    try {
      assert.deepEqual(
        await checkOrganization(own),
        {status:403, allowed:false}
      );
    } finally {
      await CityMembership.updateOne(
        {_id:cityMember._id},
        {$set:{status:"ACTIVE"}}
      );
    }
  });

  await t.test("Organization suspended city denied", async () => {
    await City.updateOne(
      {_id:chaibasa._id},
      {$set:{status:"SUSPENDED"}}
    );

    try {
      assert.deepEqual(
        await checkOrganization(own),
        {status:403, allowed:false}
      );
    } finally {
      await City.updateOne(
        {_id:chaibasa._id},
        {$set:{status:"ACTIVE"}}
      );
    }
  });


  // OWNER_PERMISSION_TESTS_V1

  await t.test("OWNER follows central permission policy", async () => {
    await OrganizationMember.updateOne(
      {_id:member._id},
      {$set:{role:"OWNER"}}
    );

    try {
      assert.deepEqual(
        await checkOrganization(own),
        {status:200, allowed:true}
      );

      for (const permission of [
        "SEND_PUSH",
        "VENDOR_CREATE",
        "VENDOR_COMMISSION_MANAGE",
        "VENDOR_SETTLEMENT_APPROVE"
      ]) {
        assert.deepEqual(
          await checkOrganization(own, manager, permission),
          {status:403, allowed:false}
        );
      }

      assert.deepEqual(
        await checkOrganization(other),
        {status:403, allowed:false}
      );

      assert.deepEqual(
        await checkOrganization(null),
        {status:403, allowed:false}
      );

    } finally {
      await OrganizationMember.updateOne(
        {_id:member._id},
        {$set:{role:"GENERAL_MANAGER"}}
      );
    }
  });

  await t.test("Super Admin platform authority preserved", async () => {
    assert.deepEqual(
      await checkOrganization(other, {
        userId:String(ownerId),
        role:"superadmin",
        portal:"super-admin"
      }),
      {status:200, allowed:true}
    );
  });

  await t.test("Selected branch scope remains mandatory", async () => {
    await OrganizationMember.updateOne(
      {_id:member._id},
      {$set:{
        accessScope:"SELECTED_BRANCHES",
        branchIds:[other._id]
      }}
    );

    assert.deepEqual(await stores(manager), []);
  });

  await t.test("Suspended organization membership denies access", async () => {
    await OrganizationMember.updateOne(
      {_id:member._id},
      {$set:{
        accessScope:"ALL_BRANCHES",
        status:"SUSPENDED"
      }}
    );

    assert.deepEqual(await stores(manager), []);
  });

});
