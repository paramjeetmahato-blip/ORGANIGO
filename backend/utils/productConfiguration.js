"use strict";

const {
  validateVariant,
} = require("./advancedProductValidation");

const {
  validatePreparationOptions,
} = require("./preparationValidation");

const {
  calculatePrice,
} = require("./advancedPricing");


const { validateSubscription } =
  require("./subscriptionValidation");

const { calculateSubscriptionPrice } =
  require("./subscriptionPricing");

function validateProductConfiguration(input) {
  if (!input || typeof input !== "object" ||
      Array.isArray(input)) {
    throw new Error("Invalid product configuration.");
  }

  const {
    baseStockUnit,
    inventoryMode = "SHARED",
    variants,
    preparationEnabled = false,
    preparationOptions = [],
    bulkEnabled = false,
    minimumMarginBps = 0,
    weightBasis = "BEFORE_PREPARATION",
  } = input;

  if (!["GRAM", "MILLILITRE", "PIECE"].includes(baseStockUnit)) {
    throw new Error("Invalid stock unit.");
  }

  if (!["SHARED", "VARIANT"].includes(inventoryMode)) {
    throw new Error("Invalid inventory mode.");
  }

  if (typeof preparationEnabled !== "boolean" ||
      typeof bulkEnabled !== "boolean") {
    throw new Error("Invalid feature configuration.");
  }

  if (!Number.isSafeInteger(minimumMarginBps) ||
      minimumMarginBps < 0 ||
      minimumMarginBps >= 10000) {
    throw new Error("Invalid minimum profit margin.");
  }

  if (weightBasis !== "BEFORE_PREPARATION") {
    throw new Error("After-preparation weight is not supported yet.");
  }

  if (!Array.isArray(variants) ||
      variants.length < 1 ||
      variants.length > 50) {
    throw new Error("Invalid product variants.");
  }

  const names = new Set();

  const validatedVariants = variants.map(inputVariant => {
    const variant = validateVariant({
      ...inputVariant,
      minimumMarginBps,
    }, baseStockUnit);

    const name = variant.name.toLowerCase();

    if (names.has(name)) {
      throw new Error("Duplicate variant name.");
    }

    names.add(name);

    const tiers = inputVariant.bulkPriceTiers ?? [];

    if (!Array.isArray(tiers) || tiers.length > 20) {
      throw new Error("Invalid bulk price tiers.");
    }

    if (!bulkEnabled && tiers.length) {
      throw new Error("Bulk pricing is disabled.");
    }

    const bulkPriceTiers = tiers.map(tier => {
      if (!tier || typeof tier !== "object" ||
          Array.isArray(tier) ||
          !Number.isSafeInteger(tier.minQuantity) ||
          tier.minQuantity < 2 ||
          tier.minQuantity > 100 ||
          !Number.isSafeInteger(tier.unitPaise) ||
          tier.unitPaise < 1) {
        throw new Error("Invalid bulk pricing tier.");
      }

      return {
        minQuantity: tier.minQuantity,
        unitPaise: tier.unitPaise,
      };
    }).sort((a, b) => a.minQuantity - b.minQuantity);

    for (const tier of bulkPriceTiers) {
      calculatePrice({
        quantity: tier.minQuantity,
        regularPaise: variant.sellingPaise,
        purchasePaise: variant.purchasePaise,
        minimumMarginBps,
        bulkEnabled,
        tiers: bulkPriceTiers,
      });
    }

    return {
      ...variant,
      bulkPriceTiers,
    };
  });

  const options = validatePreparationOptions(
    preparationOptions,
    baseStockUnit
  );

  if (!preparationEnabled && options.length) {
    throw new Error("Preparation options are disabled.");
  }

  if (preparationEnabled &&
      !options.some(option => option.isActive)) {
    throw new Error("At least one active preparation option is required.");
  }


  const subscription = validateSubscription(input.subscription);

  if (subscription.enabled) {
    for (const variant of validatedVariants) {
      calculateSubscriptionPrice({
        subscription,
        regularPaise: variant.sellingPaise,
        purchasePaise: variant.purchasePaise,
        minimumMarginBps,
        quantity: 1,
      });
    }
  }

  return {
    subscription,
    baseStockUnit,
    inventoryMode,
    preparationEnabled,
    preparationOptions: options,
    bulkEnabled,
    minimumMarginBps,
    weightBasis,
    variants: validatedVariants,
  };
}

module.exports = { validateProductConfiguration };
