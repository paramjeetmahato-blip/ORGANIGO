"use strict";

function validatePreparationOptions(options, stockUnit) {
  if (!["GRAM", "MILLILITRE", "PIECE"].includes(stockUnit)) {
    throw new Error("Invalid stock unit.");
  }

  if (!Array.isArray(options) || options.length > 30) {
    throw new Error("Invalid preparation options.");
  }

  const codes = new Set();

  return options.map(option => {
    if (!option || typeof option !== "object" ||
        Array.isArray(option)) {
      throw new Error("Invalid preparation option.");
    }

    const {
      name,
      code,
      chargePaise = 0,
      chargeBasis = "PER_PACK",
      preparationTimeMinutes = 0,
      isActive = true,
    } = option;

    if (typeof name !== "string" ||
        !name.trim() ||
        name.trim().length > 80) {
      throw new Error("Invalid preparation name.");
    }

    if (typeof code !== "string" ||
        !/^[A-Z][A-Z0-9_]{0,39}$/.test(code)) {
      throw new Error("Invalid preparation code.");
    }

    if (codes.has(code)) {
      throw new Error("Duplicate preparation option.");
    }

    codes.add(code);

    if (!Number.isSafeInteger(chargePaise) ||
        chargePaise < 0) {
      throw new Error("Invalid preparation charge.");
    }

    if (!["PER_PACK", "PER_KG", "PER_PIECE"].includes(chargeBasis)) {
      throw new Error("Invalid charge basis.");
    }

    if (chargeBasis === "PER_KG" && stockUnit !== "GRAM") {
      throw new Error("Weight-based charge requires weight inventory.");
    }

    if (chargeBasis === "PER_PIECE" && stockUnit !== "PIECE") {
      throw new Error("Piece-based charge requires piece inventory.");
    }

    if (!Number.isSafeInteger(preparationTimeMinutes) ||
        preparationTimeMinutes < 0 ||
        preparationTimeMinutes > 1440) {
      throw new Error("Invalid preparation time.");
    }

    if (typeof isActive !== "boolean") {
      throw new Error("Invalid preparation status.");
    }

    if (code === "WHOLE" && chargePaise !== 0) {
      throw new Error("Whole product cannot have preparation charges.");
    }

    return {
      name: name.trim(),
      code,
      chargePaise,
      chargeBasis,
      preparationTimeMinutes,
      isActive,
    };
  });
}

module.exports = { validatePreparationOptions };
