const mongoose = require("mongoose");

const {
  DEFAULT_RATES,
  validateRates,
} = require("../config/riderEarnings");

const rateField = (key) => ({
  type: Number,
  required: true,
  default: DEFAULT_RATES[key],
  min: 0,
  validate: {
    validator: Number.isSafeInteger,
    message: "Rate must be a safe integer.",
  },
});

const schema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      immutable: true,
    },

    branchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Branch",
      required: true,
      immutable: true,
    },

    perDropPaise: rateField("perDropPaise"),
    dailyTarget: rateField("dailyTarget"),
    targetBonusPaise: rateField("targetBonusPaise"),
    basePaise: rateField("basePaise"),

    baseDistanceMeters: rateField("baseDistanceMeters"),

    extraPerKmPaise: rateField("extraPerKmPaise"),

    tipPercent: {
      ...rateField("tipPercent"),
      max: 100,
    },

    minimumWithdrawalPaise: {
      ...rateField("minimumWithdrawalPaise"),
      min: 1,
    },

    withdrawalChargePaise: rateField(
      "withdrawalChargePaise"
    ),

    revision: {
      type: Number,
      default: 1,
      min: 1,
    },

    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true,
    optimisticConcurrency: true,
  }
);

schema.index(
  { organizationId: 1, branchId: 1 },
  { unique: true }
);

schema.pre("validate", function () {
  validateRates(this);

  if (
    this.withdrawalChargePaise >=
    this.minimumWithdrawalPaise
  ) {
    throw new Error(
      "Withdrawal charge must be below minimum withdrawal."
    );
  }
});

module.exports = mongoose.model(
  "RiderEarningSettings",
  schema
);
