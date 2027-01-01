// Each integration suite owns an isolated test signing key.
process.env.JWT_SECRET = require("node:crypto").randomBytes(32).toString("hex");

const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const express = require("express");

const User = require("../models/User");
const Branch = require("../models/Branch");
const Organization = require("../models/Organization");
const Member = require("../models/OrganizationMember");
const SubscriptionOffer = require("../models/SubscriptionOffer");
const Product = require("../models/Product");
const Category = require("../models/Category");
const StorePrice = require("../models/StorePrice");
const Inventory = require("../modules/inventory/models/Inventory");
const SecurityAudit = require("../models/SecurityAudit");

const { createLoginToken } = require("../utils/loginToken");
const { createAdminSession } = require("../utils/adminSessionService");

const router = require("../routes/subscriptionOffers");

const uri = process.env.COMMERCE_TEST_URI;

test("Subscription offer API security and atomic audit", {
  skip: !uri
}, async t => {

  assert.match(
    uri,
    /^mongodb:\/\/127\.0\.0\.1:\d+\/?(?:\?replicaSet=[a-zA-Z0-9_-]+)?$/
  );

  const dbName = "subscription_test_" +
    new mongoose.Types.ObjectId();

  await mongoose.connect(uri, { dbName });

  let server;

  t.after(async () => {
    try {
      if (server) {
        await new Promise(resolve =>
          server.close(resolve)
        );
      }

      if (mongoose.connection.name === dbName) {
        await mongoose.connection.dropDatabase();
      }
    } finally {
      await mongoose.disconnect();
    }
  });

  await Promise.all(
    Object.values(mongoose.models)
      .map(model => model.init())
  );

  const organization = await Organization.create({
    organizationCode: "KITCHEN_TEST",
    businessName: "Test Kitchen",
    approvalStatus: "APPROVED"
  });

  const otherOrganization = await Organization.create({
    organizationCode: "OTHER_TEST",
    businessName: "Other Kitchen",
    approvalStatus: "APPROVED"
  });

  const branch = await Branch.create({
    organizationId: organization._id,
    branchCode: "KITCHEN_ONE",
    branchName: "Kitchen One",
    branchType: "OWN"
  });

  const otherBranch = await Branch.create({
    organizationId: organization._id,
    branchCode: "KITCHEN_TWO",
    branchName: "Kitchen Two",
    branchType: "OWN"
  });

  const foreignBranch = await Branch.create({
    organizationId: otherOrganization._id,
    branchCode: "FOREIGN_ONE",
    branchName: "Foreign Kitchen",
    branchType: "PARTNER"
  });

  const manager = await User.create({
    name: "Test Manager",
    phone: "9000000021",
    password: "test-only-unused",
    role: "admin"
  });

  const customer = await User.create({
    name: "Test Customer",
    phone: "9000000022",
    password: "test-only-unused",
    role: "customer"
  });

  const employee = await User.create({
    name: "Test Employee",
    phone: "9000000023",
    password: "test-only-unused",
    role: "admin"
  });

  const membership = await Member.create({
    organizationId: organization._id,
    userId: manager._id,
    role: "STORE_MANAGER",
    status: "ACTIVE",
    accessScope: "SELECTED_BRANCHES",
    branchIds: [branch._id]
  });

  await Member.create({
    organizationId: organization._id,
    userId: employee._id,
    role: "PACKING_STAFF",
    status: "ACTIVE",
    accessScope: "SELECTED_BRANCHES",
    branchIds: [branch._id]
  });


  const category = await Category.create({
    name: "Test Fresh",
    slug: "test-fresh",
    department: "Fresh"
  });

  const product = await Product.create({
    name: "Test Apple",
    category: "Fruit",
    categoryId: category._id,
    price: 80,
    stock: 10
  });

  async function createListing(store, stockUnit = "PIECE") {
    const identity = {
      organizationId: store.organizationId,
      branchId: store._id,
      productId: product._id,
      variantId: null
    };

    const rate = await StorePrice.create({
      ...identity,
      purchasePaise: 4000,
      mrpPaise: 9000,
      sellingPaise: 8000,
      updatedBy: manager._id
    });

    const inventory = await Inventory.create({
      ...identity,
      stockUnit,
      quantityOnHand: 10
    });

    return { rate, inventory };
  }

  const local = await createListing(branch);
  const other = await createListing(otherBranch);
  const foreign = await createListing(foreignBranch);

  const app = express();

  app.use(express.json());
  app.use("/api/subscription-offers", router);

  await new Promise(resolve => {
    server = app.listen(0, "127.0.0.1", resolve);
  });

  const base = "http://127.0.0.1:" +
    server.address().port +
    "/api/subscription-offers/stores/";

  const config = {
    expectedVersion: null,
    pricingMode: "DYNAMIC",
    purchaseMode: "BOTH",
    enabled: true,
    allowedFrequencies: ["DAILY", "WEEKLY"],
    discountType: "PERCENTAGE",
    discountValue: 1000,
    minimumDurationDays: 7,
    maximumSubscribers: 100,
    allowPause: true,
    allowSkip: true,
    paymentMode: "PER_DELIVERY"
  };

  const listingPath = (
    store = branch,
    rate = local.rate,
    pack = "standard"
  ) => store.id + "/prices/" + rate.id + "/packs/" + pack;

  async function request(
    user,
    path = listingPath(),
    method = "GET",
    body
  ) {
    const headers = {
      "Content-Type": "application/json"
    };

    if (user) {
      headers.Authorization = "Bearer " +
        createLoginToken(
      user,
      process.env.JWT_SECRET,
      ["admin","superadmin"].includes(user.role)
        ? await createAdminSession(
            user, {},
            user.role === "superadmin"
              ? "super-admin" : "operations"
          )
        : undefined,
      user.role === "superadmin" ? "super-admin" :
      user.role === "admin" ? "operations" : undefined
    );
    }

    const response = await fetch(base + path, {
      method,
      headers,
      ...(body === undefined
        ? {}
        : {body: JSON.stringify(body)})
    });

    return {
      status: response.status,
      data: await response.json()
    };
  }

  const current = () =>
    SubscriptionOffer.findOne({
      storePriceId: local.rate._id,
      packId: null
    }).lean();

  const auditCount = () =>
    SecurityAudit.countDocuments({
      event: "SUBSCRIPTION_OFFER_UPDATED"
    });

  await t.test("Unauthenticated access blocked", async () => {
    assert.equal((await request(null)).status, 401);
  });

  await t.test("Customer access blocked", async () => {
    assert.equal((await request(customer)).status, 403);
  });

  await t.test("Packing employee blocked", async () => {
    assert.equal((await request(employee)).status, 403);
  });

  await t.test("Cross-store access blocked", async () => {
    const path = listingPath(otherBranch, other.rate);

    assert.equal((await request(manager, path)).status, 403);

    assert.equal(
      (await request(manager, path, "PUT", config)).status,
      403
    );
  });

  await t.test("Cross-organization access blocked", async () => {
    const path = listingPath(foreignBranch, foreign.rate);

    assert.equal((await request(manager, path)).status, 403);

    assert.equal(
      (await request(manager, path, "PUT", config)).status,
      403
    );
  });

  await t.test("Foreign price identity blocked", async () => {
    assert.equal(
      (await request(manager,
        listingPath(branch, foreign.rate))).status,
      404
    );
  });

  await t.test("Unknown pack blocked", async () => {
    const pack = new mongoose.Types.ObjectId().toString();

    assert.equal(
      (await request(manager,
        listingPath(branch, local.rate, pack))).status,
      404
    );
  });

  await t.test("Directory scoped and purchase cost private", async () => {
    const result = await request(
      manager, branch.id + "/listings"
    );

    assert.equal(result.status, 200, result.data.message);
    assert.equal(result.data.listings.length, 1);
    assert.equal(
      String(result.data.listings[0]._id),
      local.rate.id
    );

    assert.equal(
      JSON.stringify(result.data).includes("purchasePaise"),
      false
    );

    assert.equal(
      (await request(manager,
        foreignBranch.id + "/listings")).status,
      403
    );
  });

  await t.test("Draft read does not expose purchase cost", async () => {
    const result = await request(manager);

    assert.equal(result.status, 200, result.data.message);
    assert.equal(result.data.offer, null);
    assert.equal(result.data.unitPaise, 8000);

    assert.equal(
      JSON.stringify(result.data).includes("purchasePaise"),
      false
    );
  });

  await t.test("Unauthorized configuration fields blocked", async () => {
    for (const extra of [
      {organizationId: foreignBranch.organizationId},
      {branchId: foreignBranch.id},
      {publicationStatus: "ACTIVE"},
      {updatedBy: customer.id},
      {purchasePaise: 1},
      {paymentMode: "AUTOPAY"}
    ]) {
      const result = await request(
        manager, listingPath(), "PUT",
        {...config, ...extra}
      );

      assert.equal(result.status, 400);
    }

    assert.equal(await SubscriptionOffer.countDocuments(), 0);
  });

  await t.test("Fixed Fresh subscription blocked", async () => {
    const result = await request(
      manager, listingPath(), "PUT",
      {...config, pricingMode: "FIXED"}
    );

    assert.equal(result.status, 400);
  });

  await t.test("Loss-making discount blocked", async () => {
    const result = await request(
      manager, listingPath(), "PUT",
      {...config, discountValue: 9000}
    );

    assert.equal(result.status, 400);
    assert.equal(await SubscriptionOffer.countDocuments(), 0);
  });

  await t.test("Inactive inventory blocked", async () => {
    await Inventory.updateOne(
      {_id: local.inventory._id},
      {$set: {isActive: false}}
    );

    try {
      assert.equal((await request(manager)).status, 409);

      assert.equal(
        (await request(manager,
          listingPath(), "PUT", config)).status,
        409
      );
    } finally {
      await Inventory.updateOne(
        {_id: local.inventory._id},
        {$set: {isActive: true}}
      );
    }
  });

  await t.test("Invalid purchase cost blocked", async () => {
    await StorePrice.updateOne(
      {_id: local.rate._id},
      {$set: {purchasePaise: 0}}
    );

    try {
      assert.equal(
        (await request(manager,
          listingPath(), "PUT", config)).status,
        400
      );
    } finally {
      await StorePrice.updateOne(
        {_id: local.rate._id},
        {$set: {purchasePaise: 4000}}
      );
    }
  });


  await t.test("Configured minimum margin enforced", async () => {
    await Product.updateOne(
      {_id: product._id},
      {$set: {"advanced.minimumMarginBps": 3000}},
      {runValidators: true}
    );

    try {
      const result = await request(
        manager,
        listingPath(),
        "PUT",
        {
          ...config,
          discountValue: 4000
        }
      );

      assert.equal(result.status, 400);
      assert.equal(
        await SubscriptionOffer.countDocuments(),
        0
      );
    } finally {
      await Product.updateOne(
        {_id: product._id},
        {$set: {"advanced.minimumMarginBps": 0}}
      );
    }
  });

  await t.test("Concurrent first creation saves one draft", async () => {
    const results = await Promise.all([
      request(manager, listingPath(), "PUT", config),
      request(manager, listingPath(), "PUT", config)
    ]);

    assert.deepEqual(
      results.map(result => result.status).sort(),
      [200, 409]
    );

    assert.equal(await SubscriptionOffer.countDocuments(), 1);
    assert.equal(await auditCount(), 1);

    const offer = await current();

    assert.equal(offer.publicationStatus, "DRAFT");
    assert.equal(offer.paymentMode, "PER_DELIVERY");
    assert.equal(String(offer.branchId), branch.id);
    assert.equal(String(offer.updatedBy), manager.id);
  });

  await t.test("Authorized draft read", async () => {
    const result = await request(manager);

    assert.equal(result.status, 200);
    assert.equal(result.data.offer.enabled, true);
    assert.equal(result.data.offer.publicationStatus, "DRAFT");
  });

  await t.test("Concurrent edits allow one winner", async () => {
    const before = await current();
    const audits = await auditCount();

    const results = await Promise.all([
      request(manager, listingPath(), "PUT", {
        ...config,
        expectedVersion: before.__v,
        maximumSubscribers: 200
      }),
      request(manager, listingPath(), "PUT", {
        ...config,
        expectedVersion: before.__v,
        maximumSubscribers: 300
      })
    ]);

    assert.deepEqual(
      results.map(result => result.status).sort(),
      [200, 409]
    );

    const after = await current();

    assert.equal(after.__v, before.__v + 1);
    assert.equal(await auditCount(), audits + 1);

    const winner = results.find(r => r.status === 200);

    assert.equal(
      after.maximumSubscribers,
      winner.data.offer.maximumSubscribers
    );
  });

  await t.test("Stale configuration rejected", async () => {
    const before = await current();

    const result = await request(
      manager, listingPath(), "PUT",
      {...config, expectedVersion: before.__v - 1}
    );

    assert.equal(result.status, 409);
    assert.equal((await current()).__v, before.__v);
  });

  await t.test("Audit failure rolls back draft update", async st => {
    const before = await current();
    const audits = await auditCount();

    const mock = st.mock.method(
      SecurityAudit,
      "create",
      async () => {
        throw new Error("Simulated audit failure");
      }
    );

    try {
      const result = await request(
        manager, listingPath(), "PUT", {
          ...config,
          expectedVersion: before.__v,
          maximumSubscribers: 999
        }
      );

      assert.equal(result.status, 500);
    } finally {
      mock.mock.restore();
    }

    const after = await current();

    assert.equal(after.__v, before.__v);
    assert.equal(
      after.maximumSubscribers,
      before.maximumSubscribers
    );

    assert.equal(await auditCount(), audits);
  });


  // ADVANCED_SUBSCRIPTION_TESTS_V1

  await t.test("Inactive inventory hidden from directory", async () => {
    await Inventory.updateOne(
      {_id: local.inventory._id},
      {$set: {isActive: false}}
    );

    try {
      const result = await request(
        manager, branch.id + "/listings"
      );

      assert.equal(result.status, 200);
      assert.equal(result.data.listings.length, 0);
    } finally {
      await Inventory.updateOne(
        {_id: local.inventory._id},
        {$set: {isActive: true}}
      );
    }
  });

  await t.test("Weighted Fresh pack subscription", async () => {
    const vegetable = await Product.create({
      name: "Test Cut Carrot",
      category: "Vegetables",
      categoryId: category._id,
      price: 50,
      stock: 0
    });

    const identity = {
      organizationId: branch.organizationId,
      branchId: branch._id,
      productId: vegetable._id,
      variantId: null
    };

    const rate = await StorePrice.create({
      ...identity,
      purchasePaise: 4000,
      mrpPaise: 10000,
      sellingPaise: 8000,
      updatedBy: manager._id,
      packs: [
        {
          style: "Whole",
          grams: 500,
          yieldPercent: 100,
          basePaise: 4000,
          feePaise: 0,
          packagingPaise: 200,
          labourPaise: 0,
          minutes: 0
        },
        {
          style: "Sliced",
          grams: 500,
          yieldPercent: 80,
          basePaise: 4500,
          feePaise: 1000,
          packagingPaise: 200,
          labourPaise: 300,
          minutes: 10
        }
      ]
    });

    await Inventory.create({
      ...identity,
      stockUnit: "GRAM",
      quantityOnHand: 10000
    });

    const directory = await request(
      manager, branch.id + "/listings"
    );

    assert.equal(directory.status, 200);

    const listing = directory.data.listings.find(
      item => String(item._id) === rate.id
    );

    assert.ok(listing);
    assert.equal(listing.packs.length, 2);
    assert.equal(listing.packs[1].unitPaise, 5500);

    assert.equal(
      (await request(manager,
        listingPath(branch, rate))).status,
      400
    );

    for (const pack of rate.packs) {
      const path = listingPath(
        branch, rate, String(pack._id)
      );

      const read = await request(manager, path);

      assert.equal(read.status, 200, read.data.message);

      const saved = await request(
        manager, path, "PUT", config
      );

      assert.equal(saved.status, 200, saved.data.message);
      assert.equal(
        String(saved.data.offer.packId),
        String(pack._id)
      );
      assert.equal(saved.data.offer.publicationStatus, "DRAFT");
    }

    assert.equal(
      await SubscriptionOffer.countDocuments({
        storePriceId: rate._id
      }),
      2
    );

    const sliced = rate.packs[1];

    const path = listingPath(
      branch, rate, String(sliced._id)
    );

    const offer = await SubscriptionOffer.findOne({
      storePriceId: rate._id,
      packId: sliced._id
    });

    const loss = await request(
      manager, path, "PUT", {
        ...config,
        expectedVersion: offer.__v,
        discountValue: 5000
      }
    );

    assert.equal(loss.status, 400);
  });

  await t.test("Kitchen fixed-price subscription draft", async () => {
    const kitchenCategory = await Category.create({
      name: "Test Kitchen Meals",
      slug: "test-kitchen-meals",
      department: "Kitchen"
    });

    const meal = await Product.create({
      name: "School Tiffin",
      category: "Meals",
      categoryId: kitchenCategory._id,
      price: 60,
      stock: 20
    });

    const identity = {
      organizationId: branch.organizationId,
      branchId: branch._id,
      productId: meal._id,
      variantId: null
    };

    const rate = await StorePrice.create({
      ...identity,
      purchasePaise: 3500,
      mrpPaise: 7000,
      sellingPaise: 6000,
      updatedBy: manager._id
    });

    await Inventory.create({
      ...identity,
      stockUnit: "PIECE",
      quantityOnHand: 20
    });

    const result = await request(
      manager,
      listingPath(branch, rate),
      "PUT",
      {
        ...config,
        pricingMode: "FIXED",
        allowedFrequencies: ["DAILY", "CUSTOM_DAYS"],
        minimumDurationDays: 30
      }
    );

    assert.equal(result.status, 200, result.data.message);
    assert.equal(result.data.offer.department, "Kitchen");
    assert.equal(result.data.offer.pricingMode, "FIXED");
    assert.equal(result.data.offer.publicationStatus, "DRAFT");
    assert.equal(result.data.offer.paymentMode, "PER_DELIVERY");
  });

  await t.test("Mart dynamic pricing and fixed-price rejection", async () => {
    const martCategory = await Category.create({
      name: "Test Mart Grocery",
      slug: "test-mart-grocery",
      department: "Mart"
    });

    const grocery = await Product.create({
      name: "Monthly Rice Pack",
      category: "Grocery",
      categoryId: martCategory._id,
      price: 500,
      stock: 10
    });

    const identity = {
      organizationId: branch.organizationId,
      branchId: branch._id,
      productId: grocery._id,
      variantId: null
    };

    const rate = await StorePrice.create({
      ...identity,
      purchasePaise: 35000,
      mrpPaise: 55000,
      sellingPaise: 50000,
      updatedBy: manager._id
    });

    await Inventory.create({
      ...identity,
      stockUnit: "PIECE",
      quantityOnHand: 10
    });

    const path = listingPath(branch, rate);

    const monthly = {
      ...config,
      allowedFrequencies: ["MONTHLY"]
    };

    const blocked = await request(
      manager, path, "PUT",
      {...monthly, pricingMode: "FIXED"}
    );

    assert.equal(blocked.status, 400);

    const saved = await request(
      manager, path, "PUT", monthly
    );

    assert.equal(saved.status, 200, saved.data.message);
    assert.equal(saved.data.offer.department, "Mart");
    assert.equal(saved.data.offer.pricingMode, "DYNAMIC");
    assert.deepEqual(
      saved.data.offer.allowedFrequencies,
      ["MONTHLY"]
    );
  });


  // FINAL_SUBSCRIPTION_SECURITY_TESTS_V1

  await t.test("Variant-specific subscription isolation", async () => {
    const item = await Product.create({
      name: "Test Grocery Variants",
      category: "Grocery",
      categoryId: category._id,
      price: 80,
      stock: 10,
      pricingMode: "variants",
      variants: [
        {
          name: "500g",
          unit: "500g",
          price: 80,
          isActive: true
        },
        {
          name: "1kg",
          unit: "1kg",
          price: 150,
          isActive: false
        }
      ]
    });

    const rates = [];

    for (const variant of item.variants) {
      const identity = {
        organizationId: branch.organizationId,
        branchId: branch._id,
        productId: item._id,
        variantId: variant._id
      };

      const rate = await StorePrice.create({
        ...identity,
        purchasePaise: 4000,
        mrpPaise: 10000,
        sellingPaise: 8000,
        updatedBy: manager._id
      });

      await Inventory.create({
        ...identity,
        stockUnit: "PIECE",
        quantityOnHand: 10
      });

      rates.push(rate);
    }

    const activePath = listingPath(branch, rates[0]);
    const inactivePath = listingPath(branch, rates[1]);

    const saved = await request(
      manager, activePath, "PUT", config
    );

    assert.equal(saved.status, 200, saved.data.message);

    assert.equal(
      String(saved.data.offer.storePriceId),
      rates[0].id
    );

    assert.equal(
      (await request(manager, inactivePath)).status,
      404
    );

    assert.equal(
      (await request(
        manager, inactivePath, "PUT", config
      )).status,
      404
    );

    const directory = await request(
      manager, branch.id + "/listings"
    );

    assert.equal(directory.status, 200);

    assert.ok(directory.data.listings.some(
      row => String(row._id) === rates[0].id
    ));

    assert.ok(!directory.data.listings.some(
      row => String(row._id) === rates[1].id
    ));
  });

  await t.test("Invalid weighted pack values rejected", async () => {
    const rate = await StorePrice.findOne({
      branchId: branch._id,
      "packs.0": {$exists: true}
    });

    assert.ok(rate);

    const pack = rate.packs[0];
    const path = listingPath(
      branch, rate, String(pack._id)
    );

    for (const [field, value] of [
      ["grams", 0],
      ["grams", 25001],
      ["grams", 500.5],
      ["yieldPercent", 0],
      ["yieldPercent", 101],
      ["basePaise", -1],
      ["feePaise", -1]
    ]) {
      const original = pack[field];
      const key = "packs.0." + field;

      await StorePrice.updateOne(
        {_id: rate._id},
        {$set: {[key]: value}}
      );

      try {
        const result = await request(manager, path);

        assert.equal(
          result.status, 400,
          "Invalid field accepted: " + field
        );
      } finally {
        await StorePrice.updateOne(
          {_id: rate._id},
          {$set: {[key]: original}}
        );
      }
    }
  });

  await t.test("Super Admin session required", async st => {
    const AdminSession = require("../models/AdminSession");

    const superadmin = await User.create({
      name: "Subscription Test Super Admin",
      phone: "9000000024",
      password: "test-only-unused",
      role: "superadmin"
    });

    const sessionId = "a".repeat(64);

    let validSession = true;

    const mock = st.mock.method(
      AdminSession,
      "updateOne",
      async () => ({
        matchedCount: validSession ? 1 : 0
      })
    );

    async function superRequest(
      sid,
      path = listingPath(),
      method = "GET",
      body
    ) {
      const token = createLoginToken(
        superadmin,
        process.env.JWT_SECRET,
        sid,
        sid ? "super-admin" : undefined
      );

      const response = await fetch(base + path, {
        method,
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json"
        },
        ...(body === undefined
          ? {}
          : {body: JSON.stringify(body)})
      });

      return response.status;
    }

    try {
      assert.equal(
        await superRequest(undefined),
        401
      );

      assert.equal(
        await superRequest(sessionId),
        200
      );

      assert.equal(
        await superRequest(
          sessionId,
          listingPath(foreignBranch, foreign.rate)
        ),
        200
      );

      const before = await current();

      validSession = false;

      assert.equal(
        await superRequest(sessionId),
        401
      );

      assert.equal(
        await superRequest(
          sessionId,
          listingPath(),
          "PUT",
          {
            ...config,
            expectedVersion: before.__v
          }
        ),
        401
      );

      assert.equal(
        (await current()).__v,
        before.__v
      );
    } finally {
      mock.mock.restore();
    }
  });

  await t.test("Compound subscription index verified", async () => {
    const indexes =
      await SubscriptionOffer.collection.indexes();

    const required = indexes.find(index =>
      index.unique === true &&
      JSON.stringify(index.key) === JSON.stringify({
        organizationId: 1,
        branchId: 1,
        storePriceId: 1,
        packId: 1
      })
    );

    assert.ok(required);

    const legacy = indexes.find(index =>
      index.unique === true &&
      JSON.stringify(index.key) === JSON.stringify({
        organizationId: 1,
        branchId: 1,
        storePriceId: 1
      })
    );

    assert.equal(legacy, undefined);
  });

  await t.test("DAILY+ draft policy and preview remain scoped and read-only", async () => {
    const before = await current();
    const policy = {category:"PRODUCE",entitlements:[7,15,30],maxPauseDays:30,
      slots:[{code:"AM",label:"Morning",start:"06:00",end:"08:00",cutoffDaysBefore:1,cutoffTime:"21:00"}]};
    const invalid = await request(manager,listingPath(),"PUT",{
      ...config,expectedVersion:before.__v,schedulePolicy:{...policy,approved:true}
    });
    assert.equal(invalid.status,400);
    const saved = await request(manager,listingPath(),"PUT",{
      ...config,expectedVersion:before.__v,schedulePolicy:policy
    });
    assert.equal(saved.status,200,saved.data.message);
    assert.deepEqual(saved.data.offer.schedulePolicy,policy);
    assert.equal(saved.data.offer.publicationStatus,"DRAFT");
    const startDate = new Date(Date.now()+(3*24*60+330)*60000).toISOString().slice(0,10);
    const skipDate = new Date(Date.parse(startDate+"T00:00:00Z")+86400000).toISOString().slice(0,10);
    const input = {startDate,frequency:"DAILY",slotCode:"AM",entitlement:7,skipDates:[skipDate]};
    const previewPath = listingPath()+"/schedule-preview";
    assert.equal((await request(null,previewPath,"POST",input)).status,401);
    assert.equal((await request(customer,previewPath,"POST",input)).status,403);
    assert.equal((await request(employee,previewPath,"POST",input)).status,403);
    assert.equal((await request(manager,listingPath(foreignBranch,foreign.rate)+"/schedule-preview","POST",input)).status,403);
    const version=(await current()).__v;
    const audits=await auditCount();
    const result=await request(manager,previewPath,"POST",input);
    assert.equal(result.status,200,result.data.message);
    assert.equal(result.data.preview.scheduled,7);
    assert.equal(result.data.preview.skipped,1);
    assert.equal((await current()).__v,version);
    assert.equal(await auditCount(),audits);
    assert.equal((await request(manager,previewPath,"POST",{...input,entitlement:8})).status,400);
    // A legacy client omitting schedulePolicy must not erase it.
    const legacy=await request(manager,listingPath(),"PUT",{...config,expectedVersion:version});
    assert.equal(legacy.status,200,legacy.data.message);
    assert.deepEqual(legacy.data.offer.schedulePolicy,policy);
  });

  await t.test("Suspended manager blocked", async () => {
    await Member.updateOne(
      {_id: membership._id},
      {$set: {status: "SUSPENDED"}}
    );

    try {
      assert.equal((await request(manager)).status, 403);
    } finally {
      await Member.updateOne(
        {_id: membership._id},
        {$set: {status: "ACTIVE"}}
      );
    }
  });
});
