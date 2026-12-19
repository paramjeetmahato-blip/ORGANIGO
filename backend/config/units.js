// =====================================
// ORGANIGO UNIT CONVERSION SYSTEM
// =====================================

// Base Units:
// Weight  -> GRAM
// Liquid  -> MILLILITRE
// Count   -> PIECE

const UNIT_CONFIG = {
  weight: {
    baseUnit: "GRAM",
    units: {
      GRAM: 1,
      MG: 0.001,
      QUINTAL: 100000,
      TONNE: 1000000,
      KG: 1000,
      KILOGRAM: 1000,
    },
  },

  liquid: {
    baseUnit: "MILLILITRE",
    units: {
      ML: 1,
      MILLILITRE: 1,
      LITRE: 1000,
      LITER: 1000,
      L: 1000,
    },
  },

  count: {
    baseUnit: "PIECE",
    units: {
      PIECE: 1,
      DOZEN: 12,
      HALF_DOZEN: 6,
      PAIR: 2,
      PCS: 1,
      UNIT: 1,
    },
  },
};

// =====================================
// UNIT ALIASES
// =====================================

const UNIT_ALIASES = {
  G: "GRAM",
  MILLIGRAM: "MG",
  MILLIGRAMS: "MG",
  QUINTALS: "QUINTAL",
  TONNES: "TONNE",
  DZ: "DOZEN",
  DOZ: "DOZEN",
  DOZENS: "DOZEN",
  "HALF DOZEN": "HALF_DOZEN",
  "HALF-DOZEN": "HALF_DOZEN",
  PAIRS: "PAIR",
  GM: "GRAM",
  GRAMS: "GRAM",

  KGS: "KG",

  MLS: "ML",
  MILLILITERS: "ML",
  MILLILITRES: "ML",

  LTR: "LITRE",
  LTRS: "LITRE",
  LITERS: "LITRE",
  LITRES: "LITRE",

  PC: "PIECE",
  PIECES: "PIECE",
};

// =====================================
// NORMALIZE UNIT
// =====================================

const normalizeUnit = (unit) => {
  if (!unit || typeof unit !== "string") {
    throw new Error("Valid unit is required.");
  }

  const normalized = unit.trim().toUpperCase();

  return UNIT_ALIASES[normalized] || normalized;
};

// =====================================
// GET UNIT CONFIG
// =====================================

const getUnitConfig = (unit) => {
  const normalizedUnit = normalizeUnit(unit);

  for (const category of Object.values(UNIT_CONFIG)) {
    if (Object.prototype.hasOwnProperty.call(
      category.units,
      normalizedUnit
    )) {
      return {
        category,
        normalizedUnit,
        multiplier: category.units[normalizedUnit],
      };
    }
  }

  return null;
};

// =====================================
// CONVERT TO BASE UNIT
// =====================================

const convertToBaseUnit = (quantity, unit) => {
  const value = Number(quantity);

  if (!Number.isFinite(value) || value < 0) {
    throw new Error("Invalid quantity.");
  }

  const config = getUnitConfig(unit);

  if (!config) {
    throw new Error(`Unsupported unit: ${unit}`);
  }

  return {
    quantity: value * config.multiplier,
    unit: config.category.baseUnit,
  };
};

// =====================================
// CONVERT BETWEEN UNITS
// =====================================

const convertUnit = (quantity, fromUnit, toUnit) => {
  const from = getUnitConfig(fromUnit);
  const to = getUnitConfig(toUnit);

  if (!from || !to) {
    throw new Error("Unsupported unit.");
  }

  if (from.category !== to.category) {
    throw new Error("Cannot convert between different unit types.");
  }

  const value = Number(quantity);

  if (!Number.isFinite(value) || value < 0) {
    throw new Error("Invalid quantity.");
  }

  const baseQuantity = value * from.multiplier;

  return baseQuantity / to.multiplier;
};

// =====================================
// EXPORT
// =====================================

module.exports = {
  UNIT_CONFIG,
  normalizeUnit,
  getUnitConfig,
  convertToBaseUnit,
  convertUnit,
};