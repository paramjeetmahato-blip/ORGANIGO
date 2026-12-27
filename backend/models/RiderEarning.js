const mongoose = require("mongoose");

const money = () => ({
  type: Number,
  required: true,
  min: 0,
  immutable: true,
  validate: Number.isSafeInteger,
});

const schema = new mongoose.Schema({
  riderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
    immutable: true,
  },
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
  orderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Order",
    required: true,
    unique: true,
    immutable: true,
  },
  basePaise: money(),
  distancePaise: money(),
  tipPaise: money(),
  incentivePaise: money(),
  targetBonusPaise: {...money(), default:0},
  totalPaise: money(),
  distanceMeters: money(),
  rateRevision: money(),
  verifiedAt: {
    type: Date,
    required: true,
    immutable: true,
  },
  verifiedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
    immutable: true,
  },
}, {
  timestamps: true,
  optimisticConcurrency: true,
});

schema.index({
  riderId: 1,
  branchId: 1,
  verifiedAt: -1,
});

schema.pre("validate", function () {
  const total =
    this.basePaise +
    this.distancePaise +
    this.tipPaise +
    this.incentivePaise;

  if (
    !Number.isSafeInteger(total) ||
    total !== this.totalPaise
  ) {
    throw new Error("Invalid earning total.");
  }
});

module.exports = mongoose.model(
  "RiderEarning",
  schema
);
