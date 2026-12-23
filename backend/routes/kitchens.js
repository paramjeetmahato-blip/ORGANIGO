"use strict";

const router = require("express").Router();
const mongoose = require("mongoose");

const {
  recordSecurityEvent
} = require("../utils/securityAuditService");
const KitchenProfile = require("../models/KitchenProfile");

const {
  protect,
  authorize
} = require("../middleware/auth");

const {
  assertStoreAccess
} = require("../middleware/storeAccess");

const {
  validateKitchenConfiguration
} = require("../utils/kitchenValidation");

router.use(protect, authorize("admin", "superadmin"));

router.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

function handle(handler) {
  return async (req, res) => {
    try {
      await handler(req, res);
    } catch (error) {
      const conflict =
        error.code === 11000 ||
        error.name === "VersionError";

      const status = conflict
        ? 409
        : [400, 401, 403, 404, 409].includes(error.status)
          ? error.status
          : 500;

      res.status(status).json({
        success: false,
        message: conflict
          ? "Kitchen configuration changed. Refresh and retry."
          : status === 500
            ? "Unable to complete kitchen request."
            : error.message
      });
    }
  };
}

async function getStore(req, session = null) {
  const options = { allowSuperAdmin: true, session };

  const store = await assertStoreAccess(
    req.user,
    req.params.id,
    "MANAGE_PRODUCTS",
    options
  );

  await assertStoreAccess(
    req.user,
    req.params.id,
    "MANAGE_ORDERS",
    options
  );

  return store;
}

router.get("/stores/:id", handle(async (req, res) => {
  const store = await getStore(req);

  const profile = await KitchenProfile.findOne({
    branchId: store._id,
    organizationId: store.organizationId
  }).lean();

  res.json({
    success: true,
    profile
  });
}));

router.put("/stores/:id", handle(async (req, res) => {
  await getStore(req);

  // KITCHEN_VERSION_CHECK_V1

  if (
    !req.body ||
    typeof req.body !== "object" ||
    Array.isArray(req.body)
  ) {
    return res.status(400).json({
      success: false,
      message: "Invalid kitchen configuration."
    });
  }

  const { expectedVersion, ...configuration } = req.body;

  if (
    expectedVersion !== null &&
    (
      !Number.isSafeInteger(expectedVersion) ||
      expectedVersion < 0
    )
  ) {
    return res.status(400).json({
      success: false,
      message: "Valid configuration version required."
    });
  }

  let config;

  try {
    config = validateKitchenConfiguration(configuration);
  } catch (error) {
    return res.status(400).json({
      success: false,
      message: error.message
    });
  }

  // Activation remains disabled until audit and
  // order-capacity enforcement are integrated.
  if (config.isActive || config.acceptingOrders) {
    return res.status(409).json({
      success: false,
      message: "Kitchen activation is not available yet."
    });
  }

  // KITCHEN_AUDIT_TRANSACTION_V1

  const session = await mongoose.startSession();
  let savedProfile;

  try {
    await session.withTransaction(async () => {
      const store = await getStore(req, session);

      const filter = {
        branchId: store._id,
        organizationId: store.organizationId
      };

      let profile = await KitchenProfile
        .findOne(filter)
        .session(session);

      const currentVersion = profile
        ? profile.__v
        : null;

      if (expectedVersion !== currentVersion) {
        const error = new Error(
          "Kitchen configuration changed. Refresh and retry."
        );

        error.status = 409;
        throw error;
      }

      if (!profile) {
        profile = new KitchenProfile({
          ...filter,
          ...config
        });
      } else {
        profile.set(config);
      }

      await profile.save({ session });

      const recorded = await recordSecurityEvent({
        actorId: req.user.userId,
        actorRole: req.user.role,
        event: "KITCHEN_PROFILE_UPDATED",
        outcome: "SUCCESS",
        severity: "INFO",
        reasonCode: "SETTINGS_UPDATED",
        targetId: store._id
      }, req, session);

      if (!recorded) {
        throw new Error("Kitchen audit failed.");
      }

      savedProfile = profile.toObject();
    });

    res.json({
      success: true,
      profile: savedProfile,
      auditRecorded: true
    });

  } finally {
    await session.endSession();
  }
}));

module.exports = router;
