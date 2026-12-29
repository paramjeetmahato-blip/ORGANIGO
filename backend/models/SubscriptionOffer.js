"use strict";

const mongoose = require("mongoose");

const {
  validateSubscription
} = require("../utils/subscriptionValidation");

const {
  validatePricePolicy
} = require("../utils/subscriptionPricePolicy");

const { validateDraftPolicy } = require("../utils/subscriptionDraftPolicy");

const ref = model => ({
  type: mongoose.Schema.Types.ObjectId,
  ref: model,
  required: true,
  immutable: true
});

const schema = new mongoose.Schema({

  organizationId: ref("Organization"),
  branchId: ref("Branch"),
  productId: ref("Product"),
  storePriceId: ref("StorePrice"),

  packId: {
    type: mongoose.Schema.Types.ObjectId,
    default: null,
    immutable: true
  },

  department: {
    type: String,
    enum: ["Fresh", "Kitchen", "Mart"],
    required: true,
    immutable: true
  },

  pricingMode: {
    type: String,
    enum: ["DYNAMIC", "FIXED"],
    default: "DYNAMIC"
  },

  purchaseMode: {
    type: String,
    enum: ["ONE_TIME", "SUBSCRIPTION_ONLY", "BOTH"],
    default: "ONE_TIME"
  },

  enabled: {
    type: Boolean,
    default: false
  },

  allowedFrequencies: {
    type: [String],
    default: []
  },

  discountType: {
    type: String,
    enum: ["NONE", "FIXED", "PERCENTAGE"],
    default: "NONE"
  },

  discountValue: {
    type: Number,
    default: 0
  },

  minimumDurationDays: {
    type: Number,
    default: 1
  },

  maximumSubscribers: {
    type: Number,
    default: 100
  },

  allowPause: {
    type: Boolean,
    default: true
  },

  allowSkip: {
    type: Boolean,
    default: true
  },

  paymentMode: {
    type: String,
    enum: ["PER_DELIVERY"],
    default: "PER_DELIVERY"
  },

  // Optional, never interpreted as an approved or published policy.
  schedulePolicy: { type: mongoose.Schema.Types.Mixed, default: null },

  publicationStatus: {
    type: String,
    enum: ["DRAFT"],
    default: "DRAFT"
  },

  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  }

}, {
  timestamps: true,
  optimisticConcurrency: true,
  strict: "throw"
});

schema.pre("validate", function() {

  try {
    validateSubscription({
      purchaseMode: this.purchaseMode,
      enabled: this.enabled,
      allowedFrequencies: [...this.allowedFrequencies],
      discountType: this.discountType,
      discountValue: this.discountValue,
      minimumDurationDays: this.minimumDurationDays,
      maximumSubscribers: this.maximumSubscribers,
      allowPause: this.allowPause,
      allowSkip: this.allowSkip,
      paymentMode: this.paymentMode
    });

    validateDraftPolicy(this.schedulePolicy, this.department);

    validatePricePolicy({
      department: this.department,
      pricingMode: this.pricingMode,
      maximumUnitPaise: null
    });

  } catch (error) {
    this.invalidate("enabled", error.message);
  }

});

schema.index({
  organizationId: 1,
  branchId: 1,
  storePriceId: 1,
  packId: 1
}, { unique: true });

schema.index({
  branchId: 1,
  productId: 1
});

module.exports =
  mongoose.models.SubscriptionOffer ||
  mongoose.model("SubscriptionOffer", schema);
