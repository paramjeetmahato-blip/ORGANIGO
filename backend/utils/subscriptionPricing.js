"use strict";

const { validateSubscription } = require("./subscriptionValidation");
const { calculatePrice } = require("./advancedPricing");

function calculateSubscriptionPrice({
  subscription,
  regularPaise,
  purchasePaise,
  quantity = 1,
  additionalCostPaise = 0,
  minimumMarginBps = 0,
}) {
  const config = validateSubscription(subscription);

  if (!config.enabled) {
    throw new Error("Subscription is disabled.");
  }

  if (!Number.isSafeInteger(regularPaise) || regularPaise < 1 ||
      !Number.isSafeInteger(purchasePaise) || purchasePaise < 1) {
    throw new Error("Invalid product price or purchase cost.");
  }

  let discountPaise = 0;

  if (config.discountType === "FIXED") {
    discountPaise = config.discountValue;
  }

  if (config.discountType === "PERCENTAGE") {
    discountPaise = Number(
      BigInt(regularPaise) *
      BigInt(config.discountValue) / 10000n
    );
  }

  const subscriptionPaise = regularPaise - discountPaise;

  if (subscriptionPaise < 1) {
    throw new Error("Invalid subscription price.");
  }

  const result = calculatePrice({
    quantity,
    regularPaise: subscriptionPaise,
    purchasePaise,
    additionalCostPaise,
    minimumMarginBps,
    bulkEnabled: false,
  });

  const normalTotal = regularPaise * quantity;

  if (!Number.isSafeInteger(normalTotal)) {
    throw new Error("Price exceeds supported limits.");
  }

  return {
    quantity,
    regularPaise,
    subscriptionPaise,
    discountPaise,
    normalTotal,
    subscriptionTotal: result.total,
    savings: normalTotal - result.total,
  };
}

module.exports = { calculateSubscriptionPrice };
