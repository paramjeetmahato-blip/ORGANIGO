"use strict";

const router = require("express").Router();
const mongoose = require("mongoose");

const { protect, authorize } =
  require("../middleware/auth");

const { assertStoreAccess } =
  require("../middleware/storeAccess");

const { recordSecurityEvent } =
  require("../utils/securityAuditService");

const { validateSubscription } =
  require("../utils/subscriptionValidation");

const { validatePricePolicy } =
  require("../utils/subscriptionPricePolicy");

const Branch = require("../models/Branch");
const Product = require("../models/Product");
const Category = require("../models/Category");
const StorePrice = require("../models/StorePrice");
const Inventory = require("../models/Inventory");
const { calculateSubscriptionPrice } =
  require("../utils/subscriptionPricing");
const SubscriptionOffer = require("../models/SubscriptionOffer");
const { validateDraftPolicy, previewDraftSchedule } = require("../utils/subscriptionDraftPolicy");

router.use(protect, authorize("admin", "superadmin"));

router.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

function check(condition, message, status = 400) {
  if (!condition) {
    throw Object.assign(new Error(message), { status });
  }
}

const validId = value =>
  typeof value === "string" &&
  /^[a-f0-9]{24}$/i.test(value);

function run(handler) {
  return async (req, res) => {
    try {
      res.json(await handler(req));
    } catch (error) {
      const conflict =
        error.code === 11000 ||
        error.name === "VersionError";

      const status = conflict ? 409 :
        [400, 401, 403, 404, 409].includes(error.status)
          ? error.status : 500;

      res.status(status).json({
        success: false,
        message: conflict
          ? "Configuration changed. Reload and retry."
          : status === 500
            ? "Subscription configuration unavailable."
            : error.message
      });
    }
  };
}

async function context(req, session = null) {
  const { branchId, priceId, pack } = req.params;

  check(validId(branchId) && validId(priceId),
    "Invalid store or price identity.");

  check(pack === "standard" || validId(pack),
    "Invalid pack identity.");

  const access = {
    allowSuperAdmin: true,
    session
  };

  await assertStoreAccess(
    req.user, branchId, "MANAGE_PRODUCTS", access
  );

  await assertStoreAccess(
    req.user, branchId, "MANAGE_INVENTORY", access
  );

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
    unitPaise,
    purchasePaise,
    additionalCostPaise,
    minimumMarginBps:
      product.advanced?.minimumMarginBps ?? 0
  };
}


// SUBSCRIPTION_LISTINGS_V1

router.get("/stores/:branchId/listings", run(async req => {

  const { branchId } = req.params;

  check(validId(branchId), "Invalid store identity.");

  const options = { allowSuperAdmin: true };

  const branch = await assertStoreAccess(
    req.user, branchId, "MANAGE_PRODUCTS", options
  );

  await assertStoreAccess(
    req.user, branchId, "MANAGE_INVENTORY", options
  );

  const page = Number(req.query.page ?? 1);

  check(
    Number.isSafeInteger(page) &&
    page >= 1 && page <= 10000,
    "Invalid page."
  );

  const limit = 25;

  const rows = await StorePrice.aggregate([
    {
      $match: {
        organizationId: branch.organizationId,
        branchId: branch._id,
        isActive: true
      }
    },
    {
      $lookup: {
        from: Product.collection.name,
        localField: "productId",
        foreignField: "_id",
        as: "product"
      }
    },
    { $unwind: "$product" },
    {
      $match: {
        $or: [
          {
            "product.catalogBranch": null,
            "product.requestedBranch": null
          },
          {
            "product.reviewState": "APPROVED"
          }
        ]
      }
    },
    {
      $match: {
        purchasePaise: { $gt: 0 },
        sellingPaise: { $gt: 0 }
      }
    },
    {
      $lookup: {
        from: Inventory.collection.name,
        let: {
          org: "$organizationId",
          branch: "$branchId",
          product: "$productId",
          variant: { $ifNull: ["$variantId", null] }
        },
        pipeline: [
          {
            $match: {
              isActive: true,
              $expr: {
                $and: [
                  { $eq: ["$organizationId", "$$org"] },
                  { $eq: ["$branchId", "$$branch"] },
                  { $eq: ["$productId", "$$product"] },
                  {
                    $eq: [
                      { $ifNull: ["$variantId", null] },
                      "$$variant"
                    ]
                  }
                ]
              }
            }
          }
        ],
        as: "inventory"
      }
    },
    { $unwind: "$inventory" },
    {
      $match: {
        $expr: {
          $cond: [
            {
              $gt: [
                { $size: { $ifNull: ["$packs", []] } },
                0
              ]
            },
            {
              $and: [
                { $eq: ["$inventory.stockUnit", "GRAM"] },
                {
                  $eq: [
                    { $ifNull: ["$variantId", null] },
                    null
                  ]
                }
              ]
            },
            { $eq: ["$inventory.stockUnit", "PIECE"] }
          ]
        }
      }
    },
    {
      $match: {
        $expr: {
          $or: [
            {
              $eq: [
                { $ifNull: ["$variantId", null] },
                null
              ]
            },
            {
              $in: [
                "$variantId",
                {
                  $map: {
                    input: {
                      $filter: {
                        input: {
                          $ifNull: ["$product.variants", []]
                        },
                        as: "variant",
                        cond: {
                          $eq: ["$$variant.isActive", true]
                        }
                      }
                    },
                    as: "variant",
                    in: "$$variant._id"
                  }
                }
              ]
            }
          ]
        }
      }
    },
    {
      $match: {
        "product.isActive": true,
        $and: [
          {
            $or: [
              { "product.requestedBranch": null },
              { "product.requestedBranch": branch._id }
            ]
          }
        ],
        "product.reviewState": {
          $nin: ["PENDING", "REJECTED", "DISABLED"]
        },
        $or: [
          { "product.catalogBranch": null },
          { "product.catalogBranch": branch._id }
        ]
      }
    },
    {
      $lookup: {
        from: Category.collection.name,
        localField: "product.categoryId",
        foreignField: "_id",
        as: "category"
      }
    },
    { $unwind: "$category" },
    {
      $match: {
        "category.isActive": true,
        "category.parentCategory": null,
        "category.department": {
          $in: ["Fresh", "Kitchen", "Mart"]
        }
      }
    },
    {
      $lookup: {
        from: Category.collection.name,
        let: {
          subcategory: "$product.subCategoryId",
          parent: "$category._id"
        },
        pipeline: [
          {
            $match: {
              isActive: true,
              $expr: {
                $and: [
                  { $eq: ["$_id", "$$subcategory"] },
                  { $eq: ["$parentCategory", "$$parent"] }
                ]
              }
            }
          }
        ],
        as: "validSubcategory"
      }
    },
    {
      $match: {
        $expr: {
          $or: [
            {
              $eq: [
                { $ifNull: ["$product.subCategoryId", null] },
                null
              ]
            },
            {
              $gt: [{ $size: "$validSubcategory" }, 0]
            }
          ]
        }
      }
    },
    {
      $sort: {
        "product.name": 1,
        _id: 1
      }
    },
    { $skip: (page - 1) * limit },
    { $limit: limit + 1 },
    {
      $project: {
        productId: 1,
        variantId: 1,
        name: "$product.name",
        unit: "$product.unit",
        image: "$product.image",
        department: "$category.department",
        sellingPaise: 1,
        packs: {
          $map: {
            input: { $ifNull: ["$packs", []] },
            as: "pack",
            in: {
              _id: "$$pack._id",
              style: "$$pack.style",
              grams: "$$pack.grams",
              unitPaise: {
                $add: [
                  "$$pack.basePaise",
                  "$$pack.feePaise"
                ]
              }
            }
          }
        }
      }
    }
  ]);

  return {
    success: true,
    page,
    hasMore: rows.length > limit,
    listings: rows.slice(0, limit)
  };

}));

const path = "/stores/:branchId/prices/:priceId/packs/:pack";

router.get(path, run(async req => {
  const { filter, department, unitPaise } =
    await context(req);

  const offer = await SubscriptionOffer
    .findOne(filter).lean();

  check(
    !offer || offer.department === department,
    "Product department changed.",
    409
  );

  return {
    success: true,
    department,
    unitPaise,
    offer
  };
}));

router.put(path, run(async req => {
  check(req.body &&
    typeof req.body === "object" &&
    !Array.isArray(req.body),
    "Invalid configuration.");

  const {
    expectedVersion,
    pricingMode,
    schedulePolicy,
    ...input
  } = req.body;

  check(expectedVersion === null ||
    (Number.isSafeInteger(expectedVersion) &&
     expectedVersion >= 0),
    "Invalid configuration version.");

  check(["FIXED", "DYNAMIC"].includes(pricingMode),
    "Invalid pricing mode.");

  const fields = [
    "purchaseMode",
    "enabled",
    "allowedFrequencies",
    "discountType",
    "discountValue",
    "minimumDurationDays",
    "maximumSubscribers",
    "allowPause",
    "allowSkip",
    "paymentMode"
  ];

  check(Object.keys(input).every(key =>
    fields.includes(key)),
    "Unsupported configuration field.");

  let configuration;

  try {
    configuration = validateSubscription(input);
  } catch (error) {
    check(false, error.message);
  }

  return mongoose.connection.transaction(async session => {
    const {
      filter,
      department,
      unitPaise,
      purchasePaise,
      additionalCostPaise,
      minimumMarginBps
    } = await context(req, session);

    try {
      validatePricePolicy({
        department,
        pricingMode,
        maximumUnitPaise: null
      });
    } catch (error) {
      check(false, error.message);
    }

    if (configuration.enabled) {
      try {
        calculateSubscriptionPrice({
          subscription: configuration,
          regularPaise: unitPaise,
          purchasePaise,
          additionalCostPaise,
          minimumMarginBps,
          quantity: 1
        });
      } catch (error) {
        check(false, error.message);
      }
    }

    let offer = await SubscriptionOffer
      .findOne(filter).session(session);

    check(
      (offer ? offer.__v : null) === expectedVersion,
      "Configuration changed. Reload and retry.",
      409
    );

    if (offer) {
      check(offer.department === department,
        "Product department changed.", 409);
    } else {
      offer = new SubscriptionOffer({
        ...filter,
        department
      });
    }

    let policy;
    try {
      policy = validateDraftPolicy(schedulePolicy === undefined ? offer.schedulePolicy : schedulePolicy, department);
    } catch (error) {
      check(false, error.message);
    }

    offer.set({
      ...configuration,
      schedulePolicy: policy,
      pricingMode,
      publicationStatus: "DRAFT",
      updatedBy: req.user.userId
    });

    if (!offer.isNew) offer.increment();

    await offer.save({ session });

    const recorded = await recordSecurityEvent({
      actorId: req.user.userId,
      actorRole: req.user.role,
      event: "SUBSCRIPTION_OFFER_UPDATED",
      outcome: "SUCCESS",
      severity: "INFO",
      reasonCode: "SETTINGS_UPDATED",
      targetId: offer._id
    }, req, session);

    if (!recorded) {
      throw new Error("Audit recording failed.");
    }

    return {
      success: true,
      offer,
      auditRecorded: true
    };
  });
}));

// Authenticated, branch-scoped simulation. No orders or entitlements are written.
router.post(path + "/schedule-preview", run(async req => {
  const { filter, department } = await context(req);
  const offer = await SubscriptionOffer.findOne(filter).lean();
  check(offer && offer.department === department, "Subscription draft unavailable.", 404);
  try {
    return { success: true, preview: previewDraftSchedule({offer, input: req.body}) };
  } catch (error) {
    check(false, error.message);
  }
}));

module.exports = router;
