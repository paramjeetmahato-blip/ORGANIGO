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
  requestKey: {
    type: String,
    required: true,
    immutable: true,
    maxlength: 100,
  },
  amountPaise: money(),
  chargePaise: money(),
  payoutPaise: money(),
  method: {
    type: String,
    enum: ["UPI", "BANK"],
    required: true,
    immutable: true,
  },
  destinationLabel: {
    type: String,
    required: true,
    maxlength: 100,
    immutable: true,
  },
  status: {
    type: String,
    enum: [
      "PENDING",
      "PROCESSING",
      "PAID",
      "REJECTED",
    ],
    default: "PENDING",
  },
  paymentReference: {
    type: String,
    maxlength: 150,
  },
  reviewedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    default: null,
  },
  reviewedAt: Date,
  paidAt: Date,
  rejectionReason: {
    type: String,
    maxlength: 300,
    default: "",
  },
}, {
  timestamps: true,
  optimisticConcurrency: true,
});

schema.index({
  riderId: 1,
  requestKey: 1,
}, {
  unique: true,
});

schema.index({
  organizationId: 1,
  branchId: 1,
  status: 1,
  createdAt: -1,
});

schema.index({
  paymentReference: 1,
}, {
  unique: true,
  sparse: true,
});

schema.pre("validate", function () {
  if (
    this.amountPaise <= 0 ||
    this.payoutPaise <= 0 ||
    this.amountPaise !==
      this.payoutPaise + this.chargePaise
  ) {
    throw new Error("Invalid withdrawal amount.");
  }
});

module.exports = mongoose.model(
  "RiderWithdrawal",
  schema
);
