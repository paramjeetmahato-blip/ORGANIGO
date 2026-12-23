import test from "node:test";
import assert from "node:assert/strict";

import {
  bindSelectedSeller
} from "../src/utils/selectedSeller.mjs";

import {
  cartIdentity,
  cartPayload
} from "../src/utils/cartIdentity.mjs";

const sellerA = "STR-507F1F77BCF86CD799439012";
const sellerB = "STR-507F1F77BCF86CD799439013";

const product = {
  _id: "507f1f77bcf86cd799439011",
  isPartner: true,
  storeId: sellerA,
  price: 60,
  quantity: 1
};

test("Explicit seller is preserved", () => {
  const item = bindSelectedSeller(product,sellerA);

  assert.equal(item.requestedStoreId,sellerA);
  assert.equal(cartPayload(item).storeId,sellerA);
});

test("Automatic shopping remains automatic", () => {
  const item = bindSelectedSeller(product,null);

  assert.equal(cartPayload(item).storeId,null);
});

test("Different seller is rejected", () => {
  assert.equal(
    bindSelectedSeller(product,sellerB),
    null
  );
});

test("Invalid seller identifier is rejected", () => {
  assert.equal(
    bindSelectedSeller(product,"invalid"),
    null
  );
});

test("Non-partner cannot impersonate selected partner", () => {
  assert.equal(
    bindSelectedSeller({
      ...product,
      isPartner:false
    },sellerA),
    null
  );
});

test("Automatic and selected cart identities differ", () => {
  assert.notEqual(
    cartIdentity(bindSelectedSeller(product,null)),
    cartIdentity(bindSelectedSeller(product,sellerA))
  );
});

test("Original catalogue product is not mutated", () => {
  bindSelectedSeller(product,sellerA);

  assert.equal(product.requestedStoreId,undefined);
});

test("Automatic mode clears previous seller selection", () => {
  const selected = bindSelectedSeller(product,sellerA);

  assert.equal(
    bindSelectedSeller(selected,null).requestedStoreId,
    null
  );
});
