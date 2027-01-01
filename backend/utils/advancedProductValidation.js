"use strict";

const {
  calculateStockRequirement,
} = require("../modules/inventory/utils/advancedInventory");

const {
  calculatePrice,
} = require("./advancedPricing");

function money(value, name, minimum = 0) {
  if (!Number.isSafeInteger(value) || value < minimum) {
    throw new Error(`Invalid ${name}.`);
  }

  return value;
}

function validateVariant(input, baseStockUnit) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("Invalid product variant.");
  }

  const {
    name,
    packQuantity,
    packUnit,
    sellingPaise,
    purchasePaise,
    mrpPaise,
    packagingChargePaise = 0,
    minimumMarginBps = 0,
  } = input;

  if (
    typeof name !== "string" ||
    !name.trim() ||
    name.trim().length > 80
  ) {
    throw new Error("Invalid variant name.");
  }

  if (
    typeof packUnit !== "string" ||
    !packUnit.trim() ||
    packUnit.length > 40
  ) {
    throw new Error("Invalid pack unit.");
  }

  if (!Number.isFinite(packQuantity) ||
      packQuantity <= 0 ||
      packQuantity > 1000000) {
    throw new Error("Invalid pack quantity.");
  }

  money(sellingPaise, "selling price", 1);
  money(purchasePaise, "purchase price", 1);
  money(mrpPaise, "MRP", 1);
  money(packagingChargePaise, "packaging charge");

  if (sellingPaise > mrpPaise) {
    throw new Error("Selling price cannot exceed MRP.");
  }

  const stock = calculateStockRequirement({
    packQuantity,
    packUnit,
    quantity: 1,
    baseStockUnit,
  });

  if (stock.baseQuantity > 1000000000) {
    throw new Error("Pack size exceeds supported limits.");
  }

  calculatePrice({
    quantity: 1,
    regularPaise: sellingPaise,
    purchasePaise,
    minimumMarginBps,
  });

  return {
    name: name.trim(),
    packQuantity,
    packUnit: packUnit.trim().toUpperCase(),
    baseQuantity: stock.baseQuantity,
    sellingPaise,
    purchasePaise,
    mrpPaise,
    packagingChargePaise,
  };
}

module.exports = { validateVariant };
