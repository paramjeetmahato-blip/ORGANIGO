"use strict";
// Shared catalog validation. The caller must enforce customer publication or admin scope first.
const Branch = require("../models/Branch");
const Product = require("../models/Product");
const Category = require("../models/Category");
const StorePrice = require("../models/StorePrice");
const Inventory = require("../modules/inventory/models/Inventory");
const validId = value => typeof value === "string" && /^[a-f0-9]{24}$/i.test(value);
function check(condition,message,status=400) {
  if (!condition) throw Object.assign(new Error(message),{status});
}
async function resolveSubscriptionListing({branchId,priceId,pack},session=null) {
  check(validId(branchId)&&validId(priceId),"Invalid store or price identity.");
  check(pack==="standard"||validId(pack),"Invalid pack identity.");
  const branch = await Branch.findOne({
    _id: branchId,
    isActive: true
  }).session(session).lean();

  check(branch, "Store unavailable.", 404);

  const rate = await StorePrice.findOne({
    _id: priceId,
    branchId: branch._id,
    organizationId: branch.organizationId,
    isActive: true
  }).select("+purchasePaise").session(session).lean();

  check(rate, "Store price unavailable.", 404);

  const product = await Product.findOne({
    _id: rate.productId,
    isActive: true,
    reviewState: { $nin: ["PENDING", "REJECTED", "DISABLED"] },
    $or: [
      { catalogBranch: null },
      { catalogBranch: branch._id }
    ]
  }).session(session).lean();

  check(product, "Product unavailable.", 404);

  // SUBSCRIPTION_FINAL_SECURITY_V1

  check(
    !product.requestedBranch ||
    String(product.requestedBranch) === String(branch._id),
    "Seller product belongs to another store.",
    404
  );

  if (product.catalogBranch || product.requestedBranch) {
    check(
      product.reviewState === "APPROVED",
      "Seller product approval required.",
      409
    );
  }

  if (rate.variantId) {
    check(
      (product.variants || []).some(variant =>
        String(variant._id) === String(rate.variantId) &&
        variant.isActive === true
      ),
      "Product variant unavailable.",
      404
    );
  }

  const inventory = await Inventory.findOne({
    organizationId: branch.organizationId,
    branchId: branch._id,
    productId: product._id,
    variantId: rate.variantId || null,
    isActive: true
  }).session(session).lean();

  check(inventory, "Active inventory required.", 409);

  const category = await Category.findOne({
    _id: product.categoryId,
    isActive: true
  }).session(session).lean();

  check(
    category &&
    ["Fresh", "Kitchen", "Mart"].includes(category.department),
    "Assign an explicit product department first."
  );

  check(
    !category.parentCategory,
    "Assign a valid main category."
  );

  if (product.subCategoryId) {
    const subcategory = await Category.findOne({
      _id: product.subCategoryId,
      parentCategory: category._id,
      isActive: true
    }).session(session).lean();

    check(
      subcategory,
      "Product subcategory unavailable.",
      409
    );
  }

  let unitPaise = rate.sellingPaise;
  let packId = null;
  let purchasePaise = rate.purchasePaise;
  let additionalCostPaise = 0;
  let stockPerPack = 1;

  check(
    Number.isSafeInteger(purchasePaise) &&
    purchasePaise > 0,
    "Set a valid purchase cost before configuring subscriptions."
  );

  if (pack !== "standard") {
    const selected = (rate.packs || []).find(
      item => String(item._id) === pack.toLowerCase()
    );

    check(selected, "Pack unavailable.", 404);

    check(
      inventory.stockUnit === "GRAM" &&
      !rate.variantId,
      "Invalid weight-based inventory configuration."
    );

    check(
      Number.isSafeInteger(selected.grams) &&
      selected.grams > 0 &&
      selected.grams <= 25000 &&
      Number.isSafeInteger(selected.yieldPercent) &&
      selected.yieldPercent >= 1 &&
      selected.yieldPercent <= 100,
      "Invalid pack weight or yield."
    );

    const rawGrams = Math.ceil(
      selected.grams * 100 / selected.yieldPercent
    );

    check(
      Number.isSafeInteger(rawGrams) &&
      rawGrams > 0,
      "Invalid raw pack weight."
    );

    check(
      Number.isSafeInteger(selected.basePaise) &&
      selected.basePaise > 0 &&
      Number.isSafeInteger(selected.feePaise) &&
      selected.feePaise >= 0,
      "Invalid pack price or preparation fee."
    );

    stockPerPack = rawGrams;

    const rawCost =
      (BigInt(rate.purchasePaise) *
       BigInt(rawGrams) + 999n) / 1000n;

    check(
      rawCost <= BigInt(Number.MAX_SAFE_INTEGER),
      "Pack cost exceeds supported limits."
    );

    purchasePaise = Number(rawCost);

    const packaging = selected.packagingPaise ?? 0;
    const labour = selected.labourPaise ?? 0;

    check(
      [packaging, labour].every(value =>
        Number.isSafeInteger(value) && value >= 0
      ),
      "Invalid packing or labour cost."
    );

    additionalCostPaise = packaging + labour;

    check(
      Number.isSafeInteger(additionalCostPaise),
      "Additional cost exceeds supported limits."
    );

    packId = selected._id;
    unitPaise = selected.basePaise + selected.feePaise;
  } else {
    check(!(rate.packs || []).length,
      "Select an individual pack.");

    check(
      inventory.stockUnit === "PIECE",
      "Standard subscription requires pack inventory."
    );
  }

  check(Number.isSafeInteger(unitPaise) && unitPaise > 0,
    "Invalid selling price.");

  return {
    filter: {
      organizationId: branch.organizationId,
      branchId: branch._id,
      productId: product._id,
      storePriceId: rate._id,
      packId
    },
    department: category.department,
    variantId: rate.variantId || null,
    productName: product.name,
    availableQuantity: Math.floor(Number(inventory.quantityOnHand || 0) / stockPerPack),
    unitPaise,
    purchasePaise,
    additionalCostPaise,
    minimumMarginBps:
      product.advanced?.minimumMarginBps ?? 0
  };
}
module.exports={resolveSubscriptionListing};
