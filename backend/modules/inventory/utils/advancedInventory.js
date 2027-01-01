"use strict";

const {
  convertToBaseUnit
} = require("../../../config/units");

function positiveInteger(value, name) {
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new Error(`Invalid ${name}.`);
  }
}

function calculateStockRequirement({
  packQuantity,
  packUnit,
  quantity = 1,
  baseStockUnit,
  customBaseQuantity,
}) {
  positiveInteger(quantity, "order quantity");

  if (!["GRAM", "MILLILITRE", "PIECE"]
    .includes(baseStockUnit)) {
    throw new Error("Invalid stock unit.");
  }

  if (!Number.isFinite(packQuantity) ||
      packQuantity <= 0) {
    throw new Error("Invalid pack quantity.");
  }

  let baseQuantity;

  if (customBaseQuantity !== undefined) {
    positiveInteger(
      customBaseQuantity,
      "custom base quantity"
    );

    let standardConversion;

    try {
      standardConversion = convertToBaseUnit(
        packQuantity,
        packUnit
      );
    } catch {
      // Unknown custom units require admin approval
      // during product configuration.
    }

    if (
      standardConversion &&
      (
        standardConversion.unit !== baseStockUnit ||
        standardConversion.quantity !== customBaseQuantity
      )
    ) {
      throw new Error("Standard unit conversion cannot be overridden.");
    }

    baseQuantity = customBaseQuantity;

  } else {
    const converted = convertToBaseUnit(
      packQuantity,
      packUnit
    );

    if (converted.unit !== baseStockUnit) {
      throw new Error("Incompatible stock unit.");
    }

    baseQuantity = converted.quantity;
  }

  positiveInteger(baseQuantity, "base quantity");

  const requiredStock = baseQuantity * quantity;

  positiveInteger(requiredStock, "required stock");

  return {
    baseQuantity,
    requiredStock,
    stockUnit: baseStockUnit,
  };
}

function calculatePreparationCharge({
  requiredStock,
  stockUnit,
  quantity,
  chargePaise = 0,
  chargeBasis = "PER_PACK",
}) {
  positiveInteger(requiredStock, "required stock");
  positiveInteger(quantity, "quantity");

  if (!Number.isSafeInteger(chargePaise) ||
      chargePaise < 0) {
    throw new Error("Invalid preparation charge.");
  }

  let multiplier;
  let divisor = 1n;

  switch (chargeBasis) {
    case "PER_PACK":
      multiplier = BigInt(quantity);
      break;

    case "PER_KG":
      if (stockUnit !== "GRAM") {
        throw new Error("Weight-based charge requires grams.");
      }

      multiplier = BigInt(requiredStock);
      divisor = 1000n;
      break;

    case "PER_PIECE":
      if (stockUnit !== "PIECE") {
        throw new Error("Piece-based charge requires pieces.");
      }

      multiplier = BigInt(requiredStock);
      break;

    default:
      throw new Error("Invalid preparation charge basis.");
  }

  const amount = (
    BigInt(chargePaise) * multiplier +
    divisor / 2n
  ) / divisor;

  if (amount > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error("Preparation charge exceeds limits.");
  }

  return Number(amount);
}

function calculateRemainingStock(
  availableStock,
  requiredStock
) {
  if (!Number.isSafeInteger(availableStock) ||
      availableStock < 0) {
    throw new Error("Invalid available stock.");
  }

  positiveInteger(requiredStock, "required stock");

  if (requiredStock > availableStock) {
    throw new Error("Insufficient stock.");
  }

  return availableStock - requiredStock;
}

module.exports = {
  calculateStockRequirement,
  calculatePreparationCharge,
  calculateRemainingStock,
};
