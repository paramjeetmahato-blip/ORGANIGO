const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const mongoose = require("mongoose");
const crypto = require("node:crypto");

process.env.JWT_SECRET =
  crypto.randomBytes(32).toString("hex");

const City = require("../models/City");
const Branch = require("../models/Branch");
const SecurityAudit = require("../models/SecurityAudit");
const CityMembership = require("../models/CityMembership");
const User = require("../models/User");
const AdminSession = require("../models/AdminSession");
const { createLoginToken } =
  require("../utils/loginToken");

const router = require("../routes/cities");

test("City management API security", async t => {
  const uri = process.env.COMMERCE_TEST_URI;

  assert.ok(
    /^mongodb:\/\/127\.0\.0\.1:\d+\/\?replicaSet=[a-zA-Z0-9_-]+$/.test(uri || ""),
    "Isolated test database required"
  );

  await mongoose.connect(uri, {
    dbName: "city_management_test"
  });

  t.after(async () => {
    await mongoose.disconnect();
  });

  await City.init();
  await CityMembership.init();

  const users = {
    superadmin: {
      _id: "507f1f77bcf86cd799439011",
      role: "superadmin",
      isActive: true
    },
    admin: {
      _id: "507f1f77bcf86cd799439012",
      role: "admin",
      isActive: true
    },
    customer: {
      _id: "507f1f77bcf86cd799439013",
      role: "customer",
      isActive: true
    }
  };

  const sid = "a".repeat(64);

  t.mock.method(User, "findById", id => ({
    select: async () =>
      Object.values(users).find(
        u => u._id === String(id)
      ) || null
  }));

  t.mock.method(AdminSession, "updateOne",
    async filter => ({
      matchedCount:
        filter.sessionId === sid &&
        (
          (String(filter.userId) === users.superadmin._id &&
           filter.role === "superadmin" &&
           filter.portal === "super-admin") ||
          (String(filter.userId) === users.admin._id &&
           filter.role === "admin" &&
           filter.portal === "operations")
        ) ? 1 : 0
    })
  );

  const app = express();
  app.use(express.json());
  app.use("/api/super-admin/cities", router);

  const server = await new Promise(resolve => {
    const instance = app.listen(0, "127.0.0.1",
      () => resolve(instance));
  });

  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
  });

  const url = "http://127.0.0.1:" +
    server.address().port +
    "/api/super-admin/cities";

  function token(role) {
    return createLoginToken(
      users[role],
      process.env.JWT_SECRET,
      role === "customer" ? undefined : sid,
      role === "superadmin" ? "super-admin" :
      role === "admin" ? "operations" : undefined
    );
  }

  async function request(role, method = "GET", body, path = "") {
    const headers = {
      "Content-Type": "application/json"
    };

    if (role) {
      headers.Authorization = "Bearer " +
        (role === "invalid" ? "invalid-token" : token(role));
    }

    return fetch(url + path, {
      method,
      headers,
      body: body === undefined
        ? undefined : JSON.stringify(body)
    });
  }

  const city = {
    cityCode: "CHAIBASA",
    cityName: "Chaibasa",
    district: "West Singhbhum",
    state: "Jharkhand"
  };

  await t.test("Unauthenticated access denied", async () => {
    assert.equal((await request(null)).status, 401);
  });

  await t.test("Invalid JWT denied", async () => {
    assert.equal((await request("invalid")).status, 401);
  });

  await t.test("Customer access denied", async () => {
    assert.equal((await request("customer")).status, 403);
  });

  await t.test("Operations Admin access denied", async () => {
    assert.equal((await request("admin")).status, 403);
    assert.equal(
      (await request("admin", "POST", city)).status, 403
    );
  });

  await t.test("Super Admin can list cities", async () => {
    const response = await request("superadmin");
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
  });

  await t.test("Invalid city rejected", async () => {
    assert.equal(
      (await request("superadmin", "POST", {})).status, 400
    );
  });

  await t.test("City created as PLANNED", async () => {
    const response = await request(
      "superadmin", "POST", {
        ...city,
        status: "ACTIVE",
        createdBy: users.admin._id
      }
    );

    assert.equal(response.status, 201);

    const data = await response.json();

    assert.equal(data.city.status, "PLANNED");
    assert.equal(data.city.cityCode, "CHAIBASA");
    assert.equal(data.city.createdBy, users.superadmin._id);

    const saved = await City.findOne({
      cityCode: "CHAIBASA"
    });

    assert.equal(saved.status, "PLANNED");
  });

  await t.test("Duplicate city rejected", async () => {
    assert.equal(
      (await request("superadmin", "POST", city)).status, 409
    );
  });


  // Manager assignment security checks

  const savedCity = await City.findOne({
    cityCode: "CHAIBASA"
  });

  const managerPath = "/" + savedCity._id + "/managers";

  await User.collection.insertOne({
    _id: new mongoose.Types.ObjectId(users.admin._id),
    name: "Test Operations Manager",
    phone: "9000000001",
    role: "admin",
    isActive: true,
    adminTotp: "isolated-test-fixture",
    staffAccessMode: "STANDARD"
  });

  const assignment = {
    userId: users.admin._id
  };

  await t.test("Anonymous manager assignment denied", async () => {
    assert.equal(
      (await request(null, "POST", assignment, managerPath)).status,
      401
    );
  });

  await t.test("Operations Admin cannot assign managers", async () => {
    assert.equal(
      (await request("admin", "POST", assignment, managerPath)).status,
      403
    );
  });

  await t.test("Customer cannot list managers", async () => {
    assert.equal(
      (await request("customer", "GET", undefined, managerPath)).status,
      403
    );
  });

  await t.test("Invalid manager ID rejected", async () => {
    assert.equal(
      (await request("superadmin", "POST",
        { userId: "invalid" }, managerPath)).status,
      400
    );
  });

  await t.test("Customer cannot become manager", async () => {
    assert.equal(
      (await request("superadmin", "POST",
        { userId: users.customer._id }, managerPath)).status,
      400
    );
  });

  await t.test("Unknown city rejected", async () => {
    assert.equal(
      (await request("superadmin", "POST", assignment,
        "/507f1f77bcf86cd799439099/managers")).status,
      404
    );
  });

  await t.test("Manager assigned without activation", async () => {
    const response = await request("superadmin", "POST", {
      ...assignment,
      status: "ACTIVE",
      role: "OWNER",
      assignedBy: users.admin._id
    }, managerPath);

    assert.equal(response.status, 201);

    const { membership } = await response.json();

    assert.equal(membership.status, "SUSPENDED");
    assert.equal(membership.role, "OPERATIONS_MANAGER");
    assert.equal(membership.assignedBy, users.superadmin._id);
    assert.equal(membership.cityId, String(savedCity._id));
  });

  await t.test("Duplicate manager assignment rejected", async () => {
    assert.equal(
      (await request("superadmin", "POST",
        assignment, managerPath)).status,
      409
    );
  });

  await t.test("Manager membership persisted safely", async () => {
    assert.equal(await CityMembership.countDocuments(), 1);

    const member = await CityMembership.findOne({
      cityId: savedCity._id
    });

    const account = await User.collection.findOne({
      _id: new mongoose.Types.ObjectId(users.admin._id)
    });

    assert.equal(account.staffAccessMode,"CITY_MANAGED");

    assert.equal(member.status, "SUSPENDED");
    assert.equal(String(member.userId), users.admin._id);
  });


  await t.test("Manager assignment failure rolls back identity", async sub => {
    const id = new mongoose.Types.ObjectId();

    await User.collection.insertOne({
      _id:id,
      name:"Rollback Manager",
      phone:"9000000002",
      role:"admin",
      isActive:true,
      adminTotp:"isolated-test-fixture",
      staffAccessMode:"STANDARD"
    });

    const mock = sub.mock.method(
      CityMembership,"create",async () => {
        throw Error("Simulated membership write failure");
      }
    );

    try {
      const response = await request(
        "superadmin","POST",
        {userId:String(id)},managerPath
      );

      assert.equal(response.status,503);

      const account = await User.collection.findOne({_id:id});

      assert.equal(account.staffAccessMode,"STANDARD");

      assert.equal(
        await CityMembership.countDocuments({userId:id}),0
      );
    } finally {
      mock.mock.restore();
    }
  });

  // Branch discovery security checks

  const organizationId = new mongoose.Types.ObjectId();

  await Branch.create([
    ...["OWN", "FRANCHISE", "PARTNER"].map(type => ({
      organizationId,
      branchCode: "TEST_" + type,
      branchName: "Test " + type,
      branchType: type,
      cityId: savedCity._id,
      address: {
        city: "Chaibasa",
        state: "Jharkhand"
      }
    })),
    {
      organizationId,
      branchCode: "TEST_UNASSIGNED",
      branchName: "Unassigned Store",
      branchType: "OWN",
      address: {
        city: "Chaibasa",
        state: "Jharkhand"
      }
    }
  ]);

  const branchPath = "/" + savedCity._id + "/branches";
  const unassignedPath = "/branches/unassigned";

  await t.test("Anonymous branch discovery denied", async () => {
    assert.equal(
      (await request(null, "GET", undefined, branchPath)).status,
      401
    );
  });

  await t.test("Operations Admin branch discovery denied", async () => {
    assert.equal(
      (await request("admin", "GET", undefined, branchPath)).status,
      403
    );
  });

  await t.test("Customer unassigned branch discovery denied", async () => {
    assert.equal(
      (await request("customer", "GET", undefined, unassignedPath)).status,
      403
    );
  });

  await t.test("Invalid city ID rejected", async () => {
    assert.equal(
      (await request("superadmin", "GET", undefined,
        "/invalid/branches")).status,
      400
    );
  });

  await t.test("Unknown city branch discovery rejected", async () => {
    assert.equal(
      (await request("superadmin", "GET", undefined,
        "/507f1f77bcf86cd799439099/branches")).status,
      404
    );
  });

  await t.test("City branches correctly isolated", async () => {
    const response = await request(
      "superadmin", "GET", undefined, branchPath
    );

    assert.equal(response.status, 200);

    const { branches } = await response.json();

    assert.equal(branches.length, 3);

    assert.deepEqual(
      branches.map(b => b.branchType).sort(),
      ["FRANCHISE", "OWN", "PARTNER"]
    );

    assert.ok(branches.every(b =>
      b.cityId === String(savedCity._id)
    ));
  });

  await t.test("Unassigned branches correctly isolated", async () => {
    const response = await request(
      "superadmin", "GET", undefined, unassignedPath
    );

    assert.equal(response.status, 200);

    const { branches } = await response.json();

    assert.equal(branches.length, 1);
    assert.equal(branches[0].branchCode, "TEST_UNASSIGNED");
  });


  // Atomic branch assignment checks

  await SecurityAudit.init();

  const address = {
    city: "Chaibasa",
    district: "West Singhbhum",
    state: "Jharkhand"
  };

  async function makeBranch(code, extra = {}) {
    return Branch.create({
      organizationId,
      branchCode: code,
      branchName: code,
      branchType: "OWN",
      address,
      ...extra
    });
  }

  const target = await makeBranch("ASSIGN_TARGET");

  const pathFor = branch =>
    "/" + savedCity._id + "/branches/" + branch._id;

  const assign = (branch, role = "superadmin") =>
    request(role, "PATCH", {}, pathFor(branch));

  const auditCount = () => SecurityAudit.countDocuments({
    event: "BRANCH_CITY_ASSIGNED"
  });

  await t.test("Anonymous assignment denied", async () => {
    assert.equal((await assign(target, null)).status, 401);
  });

  await t.test("Operations Admin assignment denied", async () => {
    assert.equal((await assign(target, "admin")).status, 403);
  });

  await t.test("Customer assignment denied", async () => {
    assert.equal((await assign(target, "customer")).status, 403);
  });

  await t.test("Invalid branch ID rejected", async () => {
    const response = await request(
      "superadmin", "PATCH", {},
      "/" + savedCity._id + "/branches/invalid"
    );

    assert.equal(response.status, 400);
  });

  await t.test("Unknown branch rejected", async () => {
    const response = await request(
      "superadmin", "PATCH", {},
      "/" + savedCity._id +
      "/branches/507f1f77bcf86cd799439099"
    );

    assert.equal(response.status, 404);
  });

  await t.test("Address mismatch rejected", async () => {
    const branch = await makeBranch("WRONG_ADDRESS", {
      address: { ...address, city: "Ranchi" }
    });

    assert.equal((await assign(branch)).status, 409);
    assert.equal((await Branch.findById(branch._id)).cityId, null);
  });

  await t.test("Cross-city transfer blocked", async () => {
    const branch = await makeBranch("OTHER_CITY", {
      cityId: new mongoose.Types.ObjectId()
    });

    assert.equal((await assign(branch)).status, 409);

    const saved = await Branch.findById(branch._id);

    assert.equal(String(saved.cityId), String(branch.cityId));
  });

  await t.test("Unassigned managing office blocks partner", async () => {
    const office = await makeBranch("MANAGING_OFFICE");

    const partner = await makeBranch("LINKED_PARTNER", {
      branchType: "PARTNER",
      franchiseId: office._id
    });

    assert.equal((await assign(partner)).status, 409);
  });

  await t.test("Branch assignment and audit committed", async () => {
    const response = await assign(target);

    assert.equal(response.status, 200);
    assert.equal((await response.json()).changed, true);

    const saved = await Branch.findById(target._id);

    assert.equal(String(saved.cityId), String(savedCity._id));

    const audit = await SecurityAudit.findOne({
      event: "BRANCH_CITY_ASSIGNED",
      targetId: target._id
    });

    assert.ok(audit);
    assert.equal(String(audit.actorId), users.superadmin._id);
    assert.equal(audit.outcome, "SUCCESS");
  });

  await t.test("Repeated assignment creates no duplicate audit", async () => {
    const before = await auditCount();
    const response = await assign(target);

    assert.equal(response.status, 200);
    assert.equal((await response.json()).changed, false);
    assert.equal(await auditCount(), before);
  });

  await t.test("Concurrent assignment commits only once", async () => {
    const branch = await makeBranch("CONCURRENT_ASSIGN");
    const before = await auditCount();

    const responses = await Promise.all([
      assign(branch),
      assign(branch)
    ]);

    assert.ok(responses.every(r => r.status === 200));

    const results = await Promise.all(
      responses.map(r => r.json())
    );

    assert.equal(results.filter(r => r.changed).length, 1);
    assert.equal(await auditCount(), before + 1);
  });

  await t.test("Audit failure rolls back branch assignment", async sub => {
    const branch = await makeBranch("ROLLBACK_ASSIGN");
    const before = await auditCount();

    const mock = sub.mock.method(
      SecurityAudit, "create", async () => {
        throw Error("Simulated audit database failure");
      }
    );

    try {
      assert.equal((await assign(branch)).status, 503);

      const saved = await Branch.findById(branch._id);

      assert.equal(saved.cityId, null);
      assert.equal(await auditCount(), before);
    } finally {
      mock.mock.restore();
    }
  });


  // CITY_ACTIVATION_TESTS_V1

  const member = await CityMembership.findOne({
    cityId:savedCity._id,
    userId:users.admin._id
  });

  const cityStatusPath =
    "/" + savedCity._id + "/status";

  const managerStatusPath =
    managerPath + "/" + member._id + "/status";

  const setStatus = (path,status,role="superadmin") =>
    request(role,"PATCH",{status},path);

  const managerStatus = async () =>
    (await CityMembership.findById(member._id)).status;

  const currentCityStatus = async () =>
    (await City.findById(savedCity._id)).status;

  await t.test("Anonymous city activation denied",async()=>{
    assert.equal(
      (await setStatus(cityStatusPath,"ACTIVE",null)).status,
      401
    );
  });

  await t.test("Employee cannot activate city or manager",async()=>{
    for(const path of [cityStatusPath,managerStatusPath]){
      assert.equal(
        (await setStatus(path,"ACTIVE","admin")).status,403
      );
    }
  });

  await t.test("Customer cannot activate city",async()=>{
    assert.equal(
      (await setStatus(cityStatusPath,"ACTIVE","customer")).status,
      403
    );
  });

  await t.test("Invalid status rejected",async()=>{
    assert.equal(
      (await setStatus(cityStatusPath,"DELETED")).status,400
    );
  });

  await t.test("Planned city blocks manager activation",async()=>{
    assert.equal(
      (await setStatus(managerStatusPath,"ACTIVE")).status,409
    );
    assert.equal(await managerStatus(),"SUSPENDED");
  });

  await t.test("Super Admin activates city with audit",async()=>{
    assert.equal(
      (await setStatus(cityStatusPath,"ACTIVE")).status,200
    );

    assert.equal(await currentCityStatus(),"ACTIVE");

    assert.ok(await SecurityAudit.exists({
      event:"CITY_ACTIVATED",
      targetId:savedCity._id
    }));

    assert.equal(await managerStatus(),"SUSPENDED");
  });

  await t.test("Inactive manager cannot be activated",async()=>{
    await User.collection.updateOne(
      {_id:member.userId},
      {$set:{isActive:false}}
    );

    try{
      assert.equal(
        (await setStatus(managerStatusPath,"ACTIVE")).status,409
      );
    }finally{
      await User.collection.updateOne(
        {_id:member.userId},
        {$set:{isActive:true}}
      );
    }
  });

  await t.test("Manager activation revokes old sessions",async()=>{
    const oldSession=await AdminSession.create({
      userId:member.userId,
      role:"admin",
      portal:"operations",
      sessionId:crypto.randomBytes(32).toString("hex"),
      lastActivityAt:new Date(),
      expiresAt:new Date(Date.now()+3600000)
    });

    assert.equal(
      (await setStatus(managerStatusPath,"ACTIVE")).status,200
    );

    assert.equal(await managerStatus(),"ACTIVE");

    assert.ok(
      (await AdminSession.findById(oldSession._id)).revokedAt
    );

    assert.ok(await SecurityAudit.exists({
      event:"CITY_MANAGER_ACTIVATED",
      targetId:member._id
    }));
  });

  await t.test("Repeated activation creates no duplicate audit",async()=>{
    const before=await SecurityAudit.countDocuments({
      event:"CITY_MANAGER_ACTIVATED"
    });

    const response=await setStatus(managerStatusPath,"ACTIVE");

    assert.equal(response.status,200);
    assert.equal((await response.json()).changed,false);

    assert.equal(
      await SecurityAudit.countDocuments({
        event:"CITY_MANAGER_ACTIVATED"
      }),before
    );
  });

  await t.test("City suspension also suspends managers",async()=>{
    assert.equal(
      (await setStatus(cityStatusPath,"SUSPENDED")).status,200
    );

    assert.equal(await currentCityStatus(),"SUSPENDED");
    assert.equal(await managerStatus(),"SUSPENDED");
  });

  await t.test("City reactivation does not reactivate manager",async()=>{
    assert.equal(
      (await setStatus(cityStatusPath,"ACTIVE")).status,200
    );

    assert.equal(await managerStatus(),"SUSPENDED");
  });

  await t.test("Audit failure rolls back city suspension",async sub=>{
    const mock=sub.mock.method(
      SecurityAudit,"create",async()=>{
        throw Error("Simulated audit failure");
      }
    );

    try{
      assert.equal(
        (await setStatus(cityStatusPath,"SUSPENDED")).status,503
      );
      assert.equal(await currentCityStatus(),"ACTIVE");
    }finally{
      mock.mock.restore();
    }
  });

  await t.test("Concurrent activation and suspension remain safe",async()=>{
    const responses=await Promise.all([
      setStatus(managerStatusPath,"ACTIVE"),
      setStatus(cityStatusPath,"SUSPENDED")
    ]);

    assert.ok(responses.every(r=>[200,409].includes(r.status)));
    assert.equal(await currentCityStatus(),"SUSPENDED");
    assert.equal(await managerStatus(),"SUSPENDED");
  });

  await t.test("Only one city persisted", async () => {
    assert.equal(await City.countDocuments(), 1);
  });
});
