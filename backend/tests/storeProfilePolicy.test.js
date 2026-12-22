const test = require("node:test");
const assert = require("node:assert/strict");

const {
  validateStoreProfile
} = require("../utils/storeProfilePolicy");

const version = "2026-12-22T06:00:00.000Z";

function validate(fields) {
  return validateStoreProfile({
    expectedUpdatedAt: version,
    ...fields
  });
}

test("Valid store name accepted", () => {
  const result = validate({
    branchName: " ORGANIGO Main "
  });

  assert.equal(result.success, true);
  assert.equal(result.updates.branchName, "ORGANIGO Main");
});

test("Empty store name rejected", () => {
  assert.equal(
    validate({ branchName: " " }).success,
    false
  );
});

test("Valid mobile number accepted", () => {
  assert.equal(
    validate({ phone: "9876543210" }).success,
    true
  );
});

test("Invalid mobile number rejected", () => {
  assert.equal(
    validate({ phone: "12345" }).success,
    false
  );
});

test("Email normalized", () => {
  assert.equal(
    validate({ email: "STORE@EXAMPLE.COM" }).updates.email,
    "store@example.com"
  );
});

test("Invalid email rejected", () => {
  assert.equal(
    validate({ email: "invalid-email" }).success,
    false
  );
});

test("Partial address update preserves other fields", () => {
  const result = validate({
    address: { city: "Chaibasa" }
  });

  assert.deepEqual(result.updates, {
    "address.city": "Chaibasa"
  });
});

test("Valid pincode accepted", () => {
  assert.equal(
    validate({
      address: { pincode: "833201" }
    }).success,
    true
  );
});

test("Invalid pincode rejected", () => {
  assert.equal(
    validate({
      address: { pincode: "123" }
    }).success,
    false
  );
});

for (const field of [
  "_id",
  "organizationId",
  "branchCode",
  "branchType",
  "isActive",
  "isDefault",
  "managementMode",
  "marketplaceEnabled",
  "location",
  "deliveryRadiusKm"
]) {
  test("Protected field rejected: " + field, () => {
    assert.equal(
      validate({ [field]: "unauthorized" }).success,
      false
    );
  });
}

test("Unknown address field rejected", () => {
  assert.equal(
    validate({
      address: { unauthorized: true }
    }).success,
    false
  );
});

test("Missing version rejected", () => {
  assert.equal(
    validateStoreProfile({
      branchName: "Test"
    }).success,
    false
  );
});

test("Invalid version rejected", () => {
  assert.equal(
    validate({
      branchName: "Test",
      expectedUpdatedAt: "invalid"
    }).success,
    false
  );
});

test("Empty update rejected", () => {
  assert.equal(validate({}).success, false);
});

test("Control characters rejected", () => {
  assert.equal(
    validate({
      branchName: "Test\nStore"
    }).success,
    false
  );
});

test("MongoDB operator injection rejected", () => {
  assert.equal(
    validate({
      branchName: { $ne: null }
    }).success,
    false
  );
});
