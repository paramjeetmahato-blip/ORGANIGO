import test from "node:test";
import assert from "node:assert/strict";

import {
  createStoreProfileForm,
  buildStoreProfileUpdate
} from "../utils/storeProfile.mjs";

const store = {
  _id: "507f1f77bcf86cd799439012",
  branchName: "Test Store",
  branchCode: "TEST_STORE",
  phone: "9876543210",
  email: "STORE@EXAMPLE.COM",
  marketplaceEnabled: false,
  deliveryRadiusKm: 10,
  updatedAt: "2026-12-22T06:00:00.000Z",
  address: {
    city: "Chaibasa",
    state: "Jharkhand",
    pincode: "833201"
  }
};

test("Existing profile is prefilled", () => {
  const form = createStoreProfileForm(store);

  assert.equal(form.branchName, "Test Store");
  assert.equal(form.phone, "9876543210");
  assert.equal(form.address.city, "Chaibasa");
});

test("Missing fields default to empty strings", () => {
  const form = createStoreProfileForm({});

  assert.equal(form.branchName, "");
  assert.equal(form.address.landmark, "");
});

test("Unchanged profile produces no update", () => {
  const form = createStoreProfileForm(store);

  assert.equal(
    buildStoreProfileUpdate(store, form),
    null
  );
});

test("Only changed profile fields are submitted", () => {
  const form = createStoreProfileForm(store);

  form.branchName = "Updated Store";

  assert.deepEqual(
    buildStoreProfileUpdate(store, form),
    {
      expectedUpdatedAt: store.updatedAt,
      branchName: "Updated Store"
    }
  );
});

test("Only changed address fields are submitted", () => {
  const form = createStoreProfileForm(store);

  form.address.landmark = "Main Road";

  assert.deepEqual(
    buildStoreProfileUpdate(store, form),
    {
      expectedUpdatedAt: store.updatedAt,
      address: {
        landmark: "Main Road"
      }
    }
  );
});

test("Published store address changes blocked", () => {
  const published = {
    ...store,
    marketplaceEnabled: true
  };

  const form = createStoreProfileForm(published);

  form.address.city = "Other City";

  assert.throws(
    () => buildStoreProfileUpdate(published, form),
    /Disable marketplace/
  );
});

test("Published store contact changes allowed", () => {
  const published = {
    ...store,
    marketplaceEnabled: true
  };

  const form = createStoreProfileForm(published);

  form.phone = "9123456789";

  assert.equal(
    buildStoreProfileUpdate(published, form).phone,
    "9123456789"
  );
});

test("Protected fields excluded from payload", () => {
  const form = createStoreProfileForm(store);

  form.branchName = "Updated Store";
  form.branchCode = "UNAUTHORIZED";
  form.isActive = false;
  form.deliveryRadiusKm = 100;

  assert.deepEqual(
    buildStoreProfileUpdate(store, form),
    {
      expectedUpdatedAt: store.updatedAt,
      branchName: "Updated Store"
    }
  );
});

test("Missing version prevents submission", () => {
  const invalid = {
    ...store,
    updatedAt: null
  };

  assert.throws(
    () => buildStoreProfileUpdate(
      invalid,
      createStoreProfileForm(invalid)
    ),
    /version unavailable/
  );
});

test("Whitespace and email case normalized", () => {
  const form = createStoreProfileForm(store);

  form.branchName = "  Test Store  ";
  form.email = "STORE@EXAMPLE.COM";

  assert.equal(
    buildStoreProfileUpdate(store, form),
    null
  );
});

test("Optional contact field can be cleared", () => {
  const form = createStoreProfileForm(store);

  form.phone = "";

  assert.equal(
    buildStoreProfileUpdate(store, form).phone,
    ""
  );
});

test("Form editing does not mutate original store", () => {
  const form = createStoreProfileForm(store);

  form.address.city = "Other City";

  assert.equal(store.address.city, "Chaibasa");
});
