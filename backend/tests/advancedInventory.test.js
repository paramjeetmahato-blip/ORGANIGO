const test = require("node:test");
const assert = require("node:assert/strict");

const {
  calculateStockRequirement,
  calculatePreparationCharge,
  calculateRemainingStock,
} = require("../utils/advancedInventory");

for (const [packQuantity, packUnit, quantity,
  baseStockUnit, expected] of [
  [250, "GRAM", 1, "GRAM", 250],
  [0.5, "KG", 2, "GRAM", 1000],
  [2, "KG", 3, "GRAM", 6000],
  [1, "DOZEN", 2, "PIECE", 24],
  [1, "HALF DOZEN", 1, "PIECE", 6],
  [0.5, "L", 3, "MILLILITRE", 1500],
]) {
  test(`Stock conversion: ${packQuantity} ${packUnit}`, () => {
    assert.equal(
      calculateStockRequirement({
        packQuantity,
        packUnit,
        quantity,
        baseStockUnit,
      }).requiredStock,
      expected
    );
  });
}

test("Custom crate conversion", () => {
  assert.equal(calculateStockRequirement({
    packQuantity: 1,
    packUnit: "CRATE",
    customBaseQuantity: 5000,
    quantity: 2,
    baseStockUnit: "GRAM",
  }).requiredStock, 10000);
});

test("Shared stock deduction", () => {
  assert.equal(
    calculateRemainingStock(100000, 2500),
    97500
  );
});

test("Reject insufficient stock", () => {
  assert.throws(() =>
    calculateRemainingStock(500, 1000)
  );
});

test("Reject incompatible units", () => {
  assert.throws(() => calculateStockRequirement({
    packQuantity: 1,
    packUnit: "KG",
    baseStockUnit: "PIECE",
  }));
});

test("Cutting charge for half kg", () => {
  assert.equal(calculatePreparationCharge({
    requiredStock: 500,
    stockUnit: "GRAM",
    quantity: 1,
    chargePaise: 1500,
    chargeBasis: "PER_KG",
  }), 750);
});

test("Cutting charge for 2 kg", () => {
  assert.equal(calculatePreparationCharge({
    requiredStock: 2000,
    stockUnit: "GRAM",
    quantity: 1,
    chargePaise: 1500,
    chargeBasis: "PER_KG",
  }), 3000);
});

test("Per-piece preparation charge", () => {
  assert.equal(calculatePreparationCharge({
    requiredStock: 12,
    stockUnit: "PIECE",
    quantity: 1,
    chargePaise: 100,
    chargeBasis: "PER_PIECE",
  }), 1200);
});

test("Reject fractional piece inventory", () => {
  assert.throws(() => calculateStockRequirement({
    packQuantity: 0.5,
    packUnit: "PIECE",
    baseStockUnit: "PIECE",
  }));
});

test("Reject manipulated standard weight conversion", () => {
  assert.throws(() => calculateStockRequirement({
    packQuantity: 1,
    packUnit: "KG",
    quantity: 1,
    baseStockUnit: "GRAM",
    customBaseQuantity: 100,
  }));
});

test("Reject manipulated standard count conversion", () => {
  assert.throws(() => calculateStockRequirement({
    packQuantity: 1,
    packUnit: "DOZEN",
    quantity: 1,
    baseStockUnit: "PIECE",
    customBaseQuantity: 1,
  }));
});

test("Reject incompatible custom stock conversion", () => {
  assert.throws(() => calculateStockRequirement({
    packQuantity: 1,
    packUnit: "KG",
    quantity: 1,
    baseStockUnit: "PIECE",
    customBaseQuantity: 1,
  }));
});
