const test = require("node:test");
const assert = require("node:assert/strict");

const {
  validateVariant,
} = require("../utils/advancedProductValidation");

const valid = {
  name: "Carrot 500g",
  packQuantity: 0.5,
  packUnit: "KG",
  sellingPaise: 3000,
  purchasePaise: 2000,
  mrpPaise: 3500,
  minimumMarginBps: 1000,
};

test("Accept valid product variant", () => {
  assert.equal(
    validateVariant(valid, "GRAM").baseQuantity,
    500
  );
});

test("Reject negative quantity", () => {
  assert.throws(() =>
    validateVariant({...valid, packQuantity: -1}, "GRAM")
  );
});

test("Reject selling price above MRP", () => {
  assert.throws(() =>
    validateVariant({...valid, sellingPaise: 5000}, "GRAM")
  );
});

test("Reject loss-making variant", () => {
  assert.throws(() =>
    validateVariant({...valid, purchasePaise: 4000}, "GRAM")
  );
});

test("Reject fractional paise", () => {
  assert.throws(() =>
    validateVariant({...valid, sellingPaise: 3000.5}, "GRAM")
  );
});

test("Reject invalid stock unit", () => {
  assert.throws(() =>
    validateVariant(valid, "PIECE")
  );
});

test("Reject object injection in product name", () => {
  assert.throws(() =>
    validateVariant({...valid, name: {$ne: null}}, "GRAM")
  );
});

test("Reject unapproved custom unit", () => {
  assert.throws(() =>
    validateVariant({...valid, packUnit: "CRATE"}, "GRAM")
  );
});

test("Ignore caller-supplied stock conversion", () => {
  assert.equal(
    validateVariant({
      ...valid,
      baseQuantity: 1,
    }, "GRAM").baseQuantity,
    500
  );
});

test("Reject missing purchase cost", () => {
  assert.throws(() =>
    validateVariant({...valid, purchasePaise: undefined}, "GRAM")
  );
});
