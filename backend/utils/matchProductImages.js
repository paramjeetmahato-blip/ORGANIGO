const Library = require("../models/ProductImageLibrary");
const normalize = require("./normalizeProductName");

async function matchProductImages(name) {
  if (typeof name !== "string" || name.length > 150) {
    return null;
  }

  const key = normalize(name);

  if (!key) return null;

  const fields = "name images categoryId subCategoryId";

  const exact = await Library.findOne({
    mediaType:{$in:["Product",null]},
    searchKeys: key,
    isActive: true
  }).select(fields).lean();

  if (exact) return exact;

  const generic = normalize.withoutQuantity(name);

  const simplified = generic
    .replace(/^(fresh |ripe |फ्रेश )+/u, "")
    .trim();

  const keys = [...new Set([generic, simplified])]
    .filter(value => value && value !== key);

  if (!keys.length) return null;

  for (const candidate of keys) {
    const match = await Library.findOne({
      mediaType:{$in:["Product",null]},
    searchKeys: candidate,
      allowQuantityMatch: true,
      isActive: true
    }).select(fields).lean();

    if (match) return match;
  }

  return null;
}

module.exports = matchProductImages;
