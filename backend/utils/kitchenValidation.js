"use strict";

const SERVICES = Object.freeze([
  "RESTAURANT",
  "SCHOOL_TIFFIN",
  "OFFICE_LUNCH",
  "BREAKFAST",
  "MEALS",
  "SALADS",
  "JUICES"
]);

function validateKitchenConfiguration(input) {
  if (!input || typeof input !== "object" ||
      Array.isArray(input) ||
      ![Object.prototype, null].includes(
        Object.getPrototypeOf(input)
      )) {
    throw new Error("Invalid kitchen configuration.");
  }

  const allowed = [
    "services",
    "acceptsOneTimeOrders",
    "acceptsSubscriptions",
    "acceptingOrders",
    "preparationMinutes",
    "dailyMealCapacity",
    "isActive"
  ];

  for (const key of Object.keys(input)) {
    if (!allowed.includes(key)) {
      throw new Error("Unauthorized kitchen field: " + key);
    }
  }

  const {
    services = [],
    acceptsOneTimeOrders = false,
    acceptsSubscriptions = false,
    acceptingOrders = false,
    preparationMinutes = 30,
    dailyMealCapacity = 0,
    isActive = false
  } = input;

  if (!Array.isArray(services) ||
      services.length > SERVICES.length ||
      services.some(value => !SERVICES.includes(value)) ||
      new Set(services).size !== services.length) {
    throw new Error("Invalid kitchen services.");
  }

  for (const value of [
    acceptsOneTimeOrders,
    acceptsSubscriptions,
    acceptingOrders,
    isActive
  ]) {
    if (typeof value !== "boolean") {
      throw new Error("Invalid kitchen status.");
    }
  }

  if (!Number.isSafeInteger(preparationMinutes) ||
      preparationMinutes < 1 ||
      preparationMinutes > 1440) {
    throw new Error("Invalid preparation time.");
  }

  if (!Number.isSafeInteger(dailyMealCapacity) ||
      dailyMealCapacity < 0 ||
      dailyMealCapacity > 100000) {
    throw new Error("Invalid kitchen capacity.");
  }

  if (isActive && (
      !services.length ||
      dailyMealCapacity === 0 ||
      (!acceptsOneTimeOrders && !acceptsSubscriptions)
  )) {
    throw new Error("Active kitchen requires valid services, capacity and purchase mode.");
  }

  if (acceptingOrders && !isActive) {
    throw new Error("Inactive kitchen cannot accept orders.");
  }

  return {
    services: [...services],
    acceptsOneTimeOrders,
    acceptsSubscriptions,
    acceptingOrders,
    preparationMinutes,
    dailyMealCapacity,
    isActive
  };
}

module.exports = {
  SERVICES,
  validateKitchenConfiguration
};
