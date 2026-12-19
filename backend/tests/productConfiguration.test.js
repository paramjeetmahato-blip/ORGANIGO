const test = require("node:test");
const assert = require("node:assert/strict");

const {
  validateProductConfiguration,
} = require("../utils/productConfiguration");

const variant = {
  name: "Carrot 1kg",
  packQuantity: 1,
  packUnit: "KG",
  sellingPaise: 5000,
  purchasePaise: 3000,
  mrpPaise: 6000,
  bulkPriceTiers: [
    {minQuantity: 2, unitPaise: 4500},
    {minQuantity: 5, unitPaise: 4000},
  ],
};

const valid = {
  baseStockUnit: "GRAM",
  inventoryMode: "SHARED",
  minimumMarginBps: 1000,
  bulkEnabled: true,
  preparationEnabled: true,
  variants: [variant],
  preparationOptions: [{
    name: "Chopped",
    code: "CHOPPED",
    chargePaise: 1500,
    chargeBasis: "PER_KG",
  }],
};

test("Accept combined product configuration", () => {
  const result = validateProductConfiguration(valid);
  assert.equal(result.variants[0].baseQuantity, 1000);
  assert.equal(result.preparationOptions.length, 1);
});

test("Reject duplicate variants", () => {
  assert.throws(() => validateProductConfiguration({
    ...valid, variants: [variant, variant],
  }));
});

test("Reject loss-making bulk discount", () => {
  assert.throws(() => validateProductConfiguration({
    ...valid,
    variants: [{
      ...variant,
      bulkPriceTiers: [
        {minQuantity: 5, unitPaise: 2000},
      ],
    }],
  }));
});

test("Reject bulk tiers when disabled", () => {
  assert.throws(() => validateProductConfiguration({
    ...valid, bulkEnabled: false,
  }));
});

test("Reject preparation options when disabled", () => {
  assert.throws(() => validateProductConfiguration({
    ...valid, preparationEnabled: false,
  }));
});

test("Reject invalid inventory mode", () => {
  assert.throws(() => validateProductConfiguration({
    ...valid, inventoryMode: "INVALID",
  }));
});

test("Reject empty variants", () => {
  assert.throws(() => validateProductConfiguration({
    ...valid, variants: [],
  }));
});

test("Reject unsupported preparation weight basis", () => {
  assert.throws(() => validateProductConfiguration({
    ...valid, weightBasis: "AFTER_PREPARATION",
  }));
});

test("Reject invalid profit margin", () => {
  assert.throws(() => validateProductConfiguration({
    ...valid, minimumMarginBps: 10000,
  }));
});

test("Reject preparation without active options", () => {
  assert.throws(() => validateProductConfiguration({
    ...valid, preparationOptions: [],
  }));
});
