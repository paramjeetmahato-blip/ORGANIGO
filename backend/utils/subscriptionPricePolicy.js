"use strict";

const DEPARTMENTS = Object.freeze([
  "Fresh", "Kitchen", "Mart"
]);

function validatePricePolicy(input) {
  if (!input || typeof input !== "object" ||
      Array.isArray(input) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(input))) {
    throw new Error("Invalid subscription price policy.");
  }

  const allowed = [
    "department",
    "pricingMode",
    "maximumUnitPaise"
  ];

  if (Object.keys(input).some(key => !allowed.includes(key))) {
    throw new Error("Unsupported pricing field.");
  }

  const {
    department,
    pricingMode = "DYNAMIC",
    maximumUnitPaise = null
  } = input;

  if (!DEPARTMENTS.includes(department)) {
    throw new Error("Invalid department.");
  }

  if (!["DYNAMIC", "FIXED"].includes(pricingMode)) {
    throw new Error("Invalid pricing mode.");
  }

  if (pricingMode === "FIXED" && department !== "Kitchen") {
    throw new Error("Fixed plans are currently limited to Kitchen.");
  }

  if (maximumUnitPaise !== null &&
      (!Number.isSafeInteger(maximumUnitPaise) ||
       maximumUnitPaise <= 0)) {
    throw new Error("Invalid maximum price.");
  }

  if (pricingMode === "FIXED" && maximumUnitPaise !== null) {
    throw new Error("Price limits apply to dynamic subscriptions.");
  }

  return {
    department,
    pricingMode,
    maximumUnitPaise
  };
}

function resolveSubscriptionPrice({
  policy,
  currentUnitPaise,
  agreedUnitPaise,
  quantity,
  confirmedUnitPaise = null
}) {
  const config = validatePricePolicy(policy);

  if (!Number.isSafeInteger(quantity) ||
      quantity < 1 || quantity > 100) {
    throw new Error("Invalid delivery quantity.");
  }

  const unitPaise = config.pricingMode === "FIXED"
    ? agreedUnitPaise
    : currentUnitPaise;

  if (!Number.isSafeInteger(unitPaise) || unitPaise <= 0) {
    throw new Error("Invalid subscription price.");
  }

  if (config.maximumUnitPaise !== null &&
      unitPaise > config.maximumUnitPaise) {
    return {
      status: "PRICE_LIMIT_EXCEEDED",
      orderAllowed: false,
      unitPaise
    };
  }

  const totalPaise = unitPaise * quantity;

  if (!Number.isSafeInteger(totalPaise)) {
    throw new Error("Invalid subscription total.");
  }

  if (config.pricingMode === "DYNAMIC" &&
      confirmedUnitPaise !== unitPaise) {
    return {
      status: "AWAITING_CONFIRMATION",
      orderAllowed: false,
      unitPaise,
      totalPaise
    };
  }

  return {
    status: "PRICE_APPROVED",
    orderAllowed: true,
    unitPaise,
    totalPaise
  };
}

module.exports = {
  validatePricePolicy,
  resolveSubscriptionPrice
};
