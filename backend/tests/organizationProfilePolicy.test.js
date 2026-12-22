const test = require("node:test");
const assert = require("node:assert/strict");

const {
  validateOrganizationProfile: validate
} = require("../utils/organizationProfilePolicy");

test("Business name is trimmed", () => {
  assert.deepEqual(
    validate({ businessName: "  Test Store  " }),
    { businessName: "Test Store" }
  );
});

test("Empty business name rejected", () => {
  assert.throws(() => validate({ businessName: " " }));
});

test("Business email normalized", () => {
  assert.deepEqual(
    validate({ email: "TEST@example.com" }),
    { email: "test@example.com" }
  );
});

test("Invalid email rejected", () => {
  assert.throws(() => validate({ email: "invalid" }));
});

test("Valid mobile number accepted", () => {
  assert.deepEqual(
    validate({ phone: "9876543210" }),
    { phone: "9876543210" }
  );
});

test("Invalid mobile number rejected", () => {
  assert.throws(() => validate({ phone: "12345" }));
});

test("Valid business type accepted", () => {
  assert.deepEqual(
    validate({ businessType: "GROCERY" }),
    { businessType: "GROCERY" }
  );
});

test("Invalid business type rejected", () => {
  assert.throws(() => validate({ businessType: "INVALID" }));
});

test("Address uses partial field updates", () => {
  assert.deepEqual(
    validate({
      address: {
        city: "Chaibasa",
        state: "Jharkhand",
        pincode: "833201"
      }
    }),
    {
      "address.city": "Chaibasa",
      "address.state": "Jharkhand",
      "address.pincode": "833201"
    }
  );
});

test("Invalid pincode rejected", () => {
  assert.throws(() =>
    validate({ address: { pincode: "123" } })
  );
});

test("Unsupported country rejected", () => {
  assert.throws(() =>
    validate({ address: { country: "USA" } })
  );
});

test("Invalid address field rejected", () => {
  assert.throws(() =>
    validate({ address: { unknown: "value" } })
  );
});

const protectedFields = [
  "_id",
  "organizationCode",
  "ownerId",
  "approvalStatus",
  "isActive",
  "platformType",
  "marketplaceEnabled",
  "onlineStoreEnabled",
  "$set"
];

for (const field of protectedFields) {
  test("Protected field rejected: " + field, () => {
    assert.throws(() =>
      validate({ [field]: "unauthorized" })
    );
  });
}

test("Empty update rejected", () => {
  assert.throws(() => validate({}));
});

test("Array payload rejected", () => {
  assert.throws(() => validate([]));
});

test("Oversized business name rejected", () => {
  assert.throws(() =>
    validate({ businessName: "A".repeat(151) })
  );
});

test("Control characters rejected", () => {
  assert.throws(() =>
    validate({ businessName: "Test\u0000Store" })
  );
});

test("Prototype injection rejected", () => {
  assert.throws(() =>
    validate(JSON.parse('{"__proto__":{"isActive":true}}'))
  );
});
