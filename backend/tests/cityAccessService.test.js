
const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");

const City = require("../models/City");
const CityMembership = require("../models/CityMembership");

const {
  resolveCityAccess
} = require("../utils/cityAccessService");

test("City access resolver security", async t => {

  const uri = process.env.COMMERCE_TEST_URI;

  assert.ok(
    /^mongodb:\/\/127\.0\.0\.1:\d+\/\?replicaSet=[a-zA-Z0-9_-]+$/.test(uri || ""),
    "Isolated test database required"
  );

  await mongoose.connect(uri, {
    dbName: "city_access_security_test"
  });

  t.after(async () => {
    await mongoose.disconnect();
  });

  await City.init();
  await CityMembership.init();

  const ownerId = new mongoose.Types.ObjectId();
  const managerId = new mongoose.Types.ObjectId();
  const legacyId = new mongoose.Types.ObjectId();

  const manager = {
    userId: String(managerId),
    role: "admin",
    portal: "operations"
  };

  const cities = await City.create(
    ["Chaibasa", "Ranchi", "Jamshedpur"].map(name => ({
      cityCode: name.toUpperCase(),
      cityName: name,
      district: name === "Chaibasa"
        ? "West Singhbhum"
        : name === "Ranchi"
          ? "Ranchi"
          : "East Singhbhum",
      state: "Jharkhand",
      status: "ACTIVE",
      createdBy: ownerId
    }))
  );

  const [chaibasa, ranchi, jamshedpur] = cities;

  const membership = await CityMembership.create({
    cityId: chaibasa._id,
    userId: managerId,
    role: "OPERATIONS_MANAGER",
    status: "ACTIVE",
    assignedBy: ownerId
  });

  await t.test("Customer access rejected", async () => {
    await assert.rejects(
      resolveCityAccess({...manager, role:"customer"}),
      error => error.status === 403
    );
  });

  await t.test("Invalid user ID rejected", async () => {
    await assert.rejects(
      resolveCityAccess({...manager, userId:"invalid"}),
      error => error.status === 403
    );
  });

  await t.test("Legacy employee remains unmanaged", async () => {
    assert.deepEqual(
      await resolveCityAccess({
        ...manager,
        userId: String(legacyId)
      }),
      {managed:false, cityIds:[]}
    );
  });

  await t.test("Manager receives only assigned city", async () => {
    const result = await resolveCityAccess(manager);

    assert.equal(result.managed, true);

    assert.deepEqual(
      result.cityIds.map(String),
      [String(chaibasa._id)]
    );

    assert.ok(!result.cityIds.map(String).includes(
      String(ranchi._id)
    ));

    assert.ok(!result.cityIds.map(String).includes(
      String(jamshedpur._id)
    ));
  });

  await t.test("Partner portal cannot access manager city", async () => {
    assert.deepEqual(
      await resolveCityAccess({...manager,portal:"partner"}),
      {managed:true,cityIds:[]}
    );
  });

  await t.test("Franchise portal cannot access manager city", async () => {
    assert.deepEqual(
      await resolveCityAccess({...manager,portal:"franchise"}),
      {managed:true,cityIds:[]}
    );
  });

  await t.test("Missing portal denied", async () => {
    assert.deepEqual(
      await resolveCityAccess({...manager,portal:undefined}),
      {managed:true,cityIds:[]}
    );
  });

  await t.test("Suspended manager loses city access", async () => {
    await CityMembership.updateOne(
      {_id:membership._id},
      {$set:{status:"SUSPENDED"}}
    );

    assert.deepEqual(
      await resolveCityAccess(manager),
      {managed:true,cityIds:[]}
    );

    await CityMembership.updateOne(
      {_id:membership._id},
      {$set:{status:"ACTIVE"}}
    );
  });

  await t.test("Suspended city denies access", async () => {
    await City.updateOne(
      {_id:chaibasa._id},
      {$set:{status:"SUSPENDED"}}
    );

    assert.deepEqual(
      await resolveCityAccess(manager),
      {managed:true,cityIds:[]}
    );
  });

  await t.test("Planned city denies access", async () => {
    await City.updateOne(
      {_id:chaibasa._id},
      {$set:{status:"PLANNED"}}
    );

    assert.deepEqual(
      await resolveCityAccess(manager),
      {managed:true,cityIds:[]}
    );
  });

  await t.test("Active city restores eligible access", async () => {
    await City.updateOne(
      {_id:chaibasa._id},
      {$set:{status:"ACTIVE"}}
    );

    const result = await resolveCityAccess(manager);

    assert.deepEqual(
      result.cityIds.map(String),
      [String(chaibasa._id)]
    );
  });

  await t.test("Deleted membership cannot restore standard access", async () => {
    await CityMembership.deleteOne({_id:membership._id});

    try {
      assert.deepEqual(
        await resolveCityAccess({
          ...manager,
          staffAccessMode:"CITY_MANAGED"
        }),
        {managed:true,cityIds:[]}
      );
    } finally {
      await CityMembership.create({
        _id:membership._id,
        cityId:chaibasa._id,
        userId:managerId,
        role:"OPERATIONS_MANAGER",
        status:"ACTIVE",
        assignedBy:ownerId
      });
    }
  });

  await t.test("Database failure does not grant access", async sub => {
    sub.mock.method(CityMembership, "find", () => {
      throw Error("Database unavailable");
    });

    await assert.rejects(
      resolveCityAccess(manager),
      /Database unavailable/
    );
  });

});
