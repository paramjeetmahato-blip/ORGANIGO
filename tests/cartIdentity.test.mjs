import test from "node:test";
import assert from "node:assert/strict";

import {
  cartIdentity,
  cartPayload
} from "../src/utils/cartIdentity.mjs";

const productId = "a".repeat(24);
const storeA = "STR-" + "A".repeat(24);
const storeB = "STR-" + "B".repeat(24);

test("Legacy cart identity preserved", () => {
  assert.equal(
    cartIdentity({id:productId}),
    productId
  );
});

test("Different stores have independent identities", () => {
  assert.notEqual(
    cartIdentity({productId,requestedStoreId:storeA}),
    cartIdentity({productId,requestedStoreId:storeB})
  );
});

test("Selected seller preserved in API payload", () => {
  assert.deepEqual(
    cartPayload({
      productId,
      requestedStoreId:storeA,
      quantity:2
    }),
    {productId,storeId:storeA,quantity:2}
  );
});

test("Automatic allocation is not locked accidentally", () => {
  assert.equal(
    cartPayload({
      productId,
      storeId:storeA,
      quantity:1
    }).storeId,
    null
  );
});
