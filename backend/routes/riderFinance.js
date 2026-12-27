const express = require("express");

const Settings = require("../models/RiderEarningSettings");
const RiderProfile = require("../models/RiderProfile");

const {
  DEFAULT_RATES,
  validateRates,
} = require("../config/riderEarnings");

const {
  protect,
  authorize,
} = require("../middleware/auth");

const {
  getAuthorizedStores,
  assertStoreAccess,
} = require("../middleware/storeAccess");

const router = express.Router();

const RATE_KEYS = Object.keys(DEFAULT_RATES);

function rateValues(settings) {
  return Object.fromEntries(
    RATE_KEYS.map(key => [
      key,
      settings?.[key] ?? DEFAULT_RATES[key],
    ])
  );
}

function fail(res, error) {
  const status =
    error.status ||
    error.statusCode ||
    (error.code === 11000 ||
     error.name === "VersionError" ? 409 : 500);

  return res.status(status).json({
    success: false,
    message: status === 500
      ? "Unable to complete finance operation."
      : error.message,
  });
}

// RIDER - OWN STORE RATES

router.get(
  "/me/rates",
  protect,
  authorize("rider"),
  async (req, res) => {
    try {
      const profile = await RiderProfile.findOne({
        userId: req.user.userId,
        accountStatus: "ACTIVE",
      });

      if (!profile) {
        return res.status(403).json({
          success: false,
          message: "Active rider profile required.",
        });
      }

      const settings = await Settings.findOne({
        organizationId: profile.organizationId,
        branchId: profile.branchId,
      });

      return res.json({
        success: true,
        rates: rateValues(settings),
      });
    } catch (error) {
      return fail(res, error);
    }
  }
);


const finance = require("../services/riderFinance");

router.get(
  "/me/summary",
  protect,
  authorize("rider"),
  async (req, res) => {
    try {
      const profile = await RiderProfile.findOne({
        userId: req.user.userId,
        accountStatus: "ACTIVE",
      });

      if (!profile) {
        return res.status(403).json({
          success: false,
          message: "Active rider profile required.",
        });
      }

      const summary = await finance.getSummary(profile);

      return res.json({
        success: true,
        ...summary,
      });
    } catch (error) {
      return fail(res, error);
    }
  }
);

// FINANCE MANAGEMENT

router.use(
  protect,
  authorize("admin", "superadmin")
);

// AUTHORIZED STORES

router.get("/stores", async (req, res) => {
  try {
    const stores = await getAuthorizedStores(
      req.user,
      "MANAGE_ACCOUNTS",
      { allowSuperAdmin: true }
    );

    return res.json({
      success: true,
      stores,
    });
  } catch (error) {
    return fail(res, error);
  }
});

// GET STORE RATES

router.get("/:branchId/rates", async (req, res) => {
  try {
    const store = await assertStoreAccess(
      req.user,
      req.params.branchId,
      "MANAGE_ACCOUNTS",
      { allowSuperAdmin: true }
    );

    const settings = await Settings.findOne({
      organizationId: store.organizationId,
      branchId: store._id,
    });

    return res.json({
      success: true,
      rates: rateValues(settings),
      revision: settings?.revision ?? 0,
    });
  } catch (error) {
    return fail(res, error);
  }
});

// UPDATE STORE RATES

router.put("/:branchId/rates", async (req, res) => {
  try {
    const store = await assertStoreAccess(
      req.user,
      req.params.branchId,
      "MANAGE_ACCOUNTS", {allowSuperAdmin:true}
    );

    const filter = {organizationId:store.organizationId,branchId:store._id};
    let settings = await Settings.findOne(filter);
    const current = rateValues(settings);
    const bonusKeys = ["perDropPaise","dailyTarget","targetBonusPaise"];
    if(req.user.role!=="superadmin" && bonusKeys.some(key=>
      req.body?.rates?.[key]!==undefined && req.body.rates[key]!==current[key]
    )) return res.status(403).json({message:"Only Super Admin can change incentives."});
    const rates = Object.fromEntries(
      RATE_KEYS.map(key => [
        key,
        bonusKeys.includes(key) && req.body?.rates?.[key]===undefined ? current[key] : req.body?.rates?.[key],
      ])
    );

    try {
      validateRates(rates);
      if (rates.basePaise > 100000 || rates.extraPerKmPaise > 100000 || rates.baseDistanceMeters > 100000 ||
          rates.minimumWithdrawalPaise > 10000000) throw new Error("Rate exceeds the allowed limit.");

      if (
        rates.withdrawalChargePaise >=
        rates.minimumWithdrawalPaise
      ) {
        throw new Error(
          "Withdrawal charge must be below minimum withdrawal."
        );
      }

      if (rates.tipPercent !== 100) {
        throw new Error(
          "Customer tips must be paid fully to the rider."
        );
      }
    } catch (error) {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    const revision = settings?.revision ?? 0;

    if (req.body.revision !== revision) {
      return res.status(409).json({
        success: false,
        message: "Rates have changed. Refresh and retry.",
      });
    }

    if (!settings) {
      settings = new Settings({
        ...filter,
        revision: 0,
      });
    }

    Object.assign(settings, rates);

    settings.revision = revision + 1;
    settings.updatedBy = req.user.userId;

    await settings.save();

    return res.json({
      success: true,
      rates: rateValues(settings),
      revision: settings.revision,
      message: "Rider earning rates updated.",
    });
  } catch (error) {
    return fail(res, error);
  }
});

module.exports = router;
