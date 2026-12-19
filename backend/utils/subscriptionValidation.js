"use strict";

const frequencies = [
  "DAILY",
  "ALTERNATE_DAYS",
  "WEEKLY",
  "MONTHLY",
  "CUSTOM_DAYS",
];

function validateSubscription(input = {}) {
  if (!input || typeof input !== "object" ||
      Array.isArray(input)) {
    throw new Error("Invalid subscription configuration.");
  }

  const {
    purchaseMode = "ONE_TIME",
    enabled = false,
    allowedFrequencies = [],
    discountType = "NONE",
    discountValue = 0,
    minimumDurationDays = 1,
    maximumSubscribers = 100,
    allowPause = true,
    allowSkip = true,
    paymentMode = "PER_DELIVERY",
  } = input;

  if (!["ONE_TIME", "SUBSCRIPTION_ONLY", "BOTH"]
      .includes(purchaseMode)) {
    throw new Error("Invalid purchase mode.");
  }

  if (typeof enabled !== "boolean" ||
      typeof allowPause !== "boolean" ||
      typeof allowSkip !== "boolean") {
    throw new Error("Invalid subscription settings.");
  }

  if (enabled !== (purchaseMode !== "ONE_TIME")) {
    throw new Error("Inconsistent purchase mode.");
  }

  if (!Array.isArray(allowedFrequencies) ||
      allowedFrequencies.length > frequencies.length ||
      allowedFrequencies.some(item => !frequencies.includes(item)) ||
      new Set(allowedFrequencies).size !== allowedFrequencies.length) {
    throw new Error("Invalid subscription frequencies.");
  }

  if (enabled && !allowedFrequencies.length) {
    throw new Error("Select at least one delivery frequency.");
  }

  if (!["NONE", "FIXED", "PERCENTAGE"].includes(discountType)) {
    throw new Error("Invalid discount type.");
  }

  if (!Number.isSafeInteger(discountValue) ||
      discountValue < 0) {
    throw new Error("Invalid subscription discount.");
  }

  if (discountType === "NONE" && discountValue !== 0) {
    throw new Error("Discount is disabled.");
  }

  if (discountType === "PERCENTAGE" && discountValue >= 10000) {
    throw new Error("Invalid percentage discount.");
  }

  if (!enabled && (allowedFrequencies.length ||
      discountType !== "NONE" || discountValue !== 0)) {
    throw new Error("Subscription is disabled.");
  }

  if (!Number.isSafeInteger(minimumDurationDays) ||
      minimumDurationDays < 1 ||
      minimumDurationDays > 365) {
    throw new Error("Invalid subscription duration.");
  }

  if (!Number.isSafeInteger(maximumSubscribers) ||
      maximumSubscribers < 1 ||
      maximumSubscribers > 100000) {
    throw new Error("Invalid subscriber capacity.");
  }

  if (paymentMode !== "PER_DELIVERY") {
    throw new Error("Payment mode is not supported yet.");
  }

  return {
    purchaseMode,
    enabled,
    allowedFrequencies: [...allowedFrequencies],
    discountType,
    discountValue,
    minimumDurationDays,
    maximumSubscribers,
    allowPause,
    allowSkip,
    paymentMode,
  };
}

module.exports = { validateSubscription };
