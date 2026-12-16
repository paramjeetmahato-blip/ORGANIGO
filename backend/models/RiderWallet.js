const mongoose = require("mongoose");

const balance = () => ({
  type: Number,
  default: 0,
  required: true,
  min: 0,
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
  currency: {
    type: String,
    enum: ["INR"],
    default: "INR",
    immutable: true,
  },
  totalEarnedPaise: balance(),
  availablePaise: balance(),
  reservedPaise: balance(),
  totalWithdrawnPaise: balance(),
  totalFeesPaise: balance(),
}, {
  timestamps: true,
  optimisticConcurrency: true,
});

schema.index({
  riderId: 1,
  organizationId: 1,
  branchId: 1,
}, {
  unique: true,
});

schema.pre("validate", function () {
  const accounted =
    this.availablePaise +
    this.reservedPaise +
    this.totalWithdrawnPaise +
    this.totalFeesPaise;

  if (
    !Number.isSafeInteger(accounted) ||
    accounted !== this.totalEarnedPaise
  ) {
    throw new Error("Wallet balance mismatch.");
  }
});

module.exports = mongoose.model(
  "RiderWallet",
  schema
);
