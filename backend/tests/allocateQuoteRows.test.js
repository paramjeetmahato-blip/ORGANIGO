const test = require("node:test");
const assert = require("node:assert/strict");

const {
  allocateQuoteRows
} = require("../utils/allocateQuoteRows");

const productId = "507f1f77bcf86cd799439011";

const store = {
  code: "STR-507F1F77BCF86CD799439012",
  name: "Test Partner"
};

const automatic = {
  productId,
  quantity: 2,
  available: true,
  storeId: store.code,
  requestedStoreId: null
};

const selected = {
  ...automatic,
  quantity: 3,
  requestedStoreId: store.code
};

const quoted = {
  productId,
  quantity: 5,
  price: 55
};

test("Same seller selections retain separate cart identities", () => {
  const rows = allocateQuoteRows(
    [automatic, selected],
    [quoted],
    store
  );

  assert.equal(rows.length, 2);
  assert.equal(rows[0].quantity, 2);
  assert.equal(rows[1].quantity, 3);
  assert.equal(rows[0].requestedStoreId, null);
  assert.equal(rows[1].requestedStoreId, store.code);
});

test("Authoritative bulk price is preserved", () => {
  const rows = allocateQuoteRows(
    [automatic, selected],
    [quoted],
    store
  );

  assert.equal(
    rows.reduce((sum, row) =>
      sum + row.quantity * row.price, 0),
    275
  );
});

test("Quantity mismatch is rejected", () => {
  assert.throws(() => allocateQuoteRows(
    [automatic, selected],
    [{...quoted, quantity: 4}],
    store
  ), /allocation changed/);
});

test("Missing quote row is rejected", () => {
  assert.throws(() => allocateQuoteRows(
    [automatic, selected],
    [],
    store
  ), /allocation changed/);
});

test("Cross-store allocation is rejected", () => {
  assert.throws(() => allocateQuoteRows(
    [automatic, {
      ...selected,
      storeId: "STR-507F1F77BCF86CD799439013"
    }],
    [quoted],
    store
  ), /allocation changed/);
});

test("Duplicate cart identity is rejected", () => {
  assert.throws(() => allocateQuoteRows(
    [automatic, automatic],
    [{...quoted, quantity: 4}],
    store
  ), /allocation changed/);
});

test("Unavailable products are rejected", () => {
  assert.throws(() => allocateQuoteRows(
    [{...automatic, available: false}],
    [{...quoted, quantity: 2}],
    store
  ), /allocation changed/);
});

test("Selected seller cannot be silently replaced", () => {
  assert.throws(() => allocateQuoteRows(
    [{
      ...selected,
      requestedStoreId:
        "STR-507F1F77BCF86CD799439013"
    }],
    [{...quoted, quantity: 3}],
    store
  ), /allocation changed/);
});
