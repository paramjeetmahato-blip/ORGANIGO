"use strict";

function requireInteger(value, name, min = 0) {
  if (!Number.isSafeInteger(value) || value < min) {
    throw new Error(`Invalid ${name}.`);
  }
}

function calculatePrice({
  quantity,
  regularPaise,
  purchasePaise = 0,
  preparationPaise = 0,
  packagingPaise = 0,
  additionalCostPaise = 0,
  minimumMarginBps = 0,
  bulkEnabled = false,
  tiers = [],
}) {
  requireInteger(quantity, "quantity", 1);
  requireInteger(regularPaise, "regular price", 1);
  requireInteger(purchasePaise, "purchase price");
  requireInteger(preparationPaise, "preparation charge");
  requireInteger(packagingPaise, "packaging charge");
  requireInteger(additionalCostPaise, "additional cost");
  requireInteger(minimumMarginBps, "minimum margin");

  if (minimumMarginBps >= 10000) {
    throw new Error("Minimum margin must be below 100%.");
  }

  if (typeof bulkEnabled !== "boolean" ||
      !Array.isArray(tiers)) {
    throw new Error("Invalid bulk pricing configuration.");
  }

  let sellingPaise = regularPaise;
  let previousMinimum = 0;
  let previousPrice = regularPaise;

  const sorted = [...tiers].sort(
    (a, b) => a.minQuantity - b.minQuantity
  );

  for (const tier of sorted) {
    requireInteger(tier.minQuantity, "bulk quantity", 2);
    requireInteger(tier.unitPaise, "bulk price", 1);

    if (tier.minQuantity <= previousMinimum ||
        tier.unitPaise > previousPrice) {
      throw new Error("Invalid bulk pricing tier.");
    }

    previousMinimum = tier.minQuantity;
    previousPrice = tier.unitPaise;

    if (bulkEnabled && quantity >= tier.minQuantity) {
      sellingPaise = tier.unitPaise;
    }
  }

  const regularTotal = regularPaise * quantity;
  const productTotal = sellingPaise * quantity;
  const preparationTotal = preparationPaise * quantity;
  const packagingTotal = packagingPaise * quantity;

  const total = productTotal +
    preparationTotal + packagingTotal;

  const totalCost = (purchasePaise +
    additionalCostPaise) * quantity;

  const savings = regularTotal - productTotal;

  if (![regularTotal, productTotal, preparationTotal,
        packagingTotal, total, totalCost, savings]
        .every(Number.isSafeInteger)) {
    throw new Error("Price exceeds supported limits.");
  }

  const profit = total - totalCost;

  if (BigInt(profit) * 10000n <
      BigInt(total) * BigInt(minimumMarginBps)) {
    throw new Error("Price is below minimum profit margin.");
  }

  return {
    quantity,
    regularPaise,
    sellingPaise,
    regularTotal,
    productTotal,
    preparationTotal,
    packagingTotal,
    savings,
    total,
  };
}

module.exports = { calculatePrice };
