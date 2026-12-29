"use strict";

const mongoose = require("mongoose");
const { enrollmentSchema } = require("./subscriptionDraftSchemas");

const ref = model => ({
  type: mongoose.Schema.Types.ObjectId,
  ref: model,
  required: true,
  immutable: true
});

const positiveMoney = () => ({
  type: Number,
  default: null,
  min: 1,
  validate: value =>
    value === null || Number.isSafeInteger(value)
});

const schema = new mongoose.Schema({

  // Optional on legacy drafts. Contains a frozen offer, address, and non-payable product estimate.
  enrollment: {type:enrollmentSchema,default:undefined,immutable:true},

  customerId: ref("User"),
  organizationId: ref("Organization"),
  branchId: ref("Branch"),
  productId: ref("Product"),

  department: {
    type: String,
    enum: ["Fresh", "Kitchen", "Mart"],
    required: true,
    immutable: true
  },

  quantity: {
    type: Number,
    required: true,
    min: 1,
    max: 100,
    validate: Number.isSafeInteger
  },

  pricingMode: {
    type: String,
    enum: ["DYNAMIC", "FIXED"],
    required: true,
    immutable: true
  },

  agreedUnitPaise: {
    ...positiveMoney(),
    immutable: true
  },

  maximumUnitPaise: positiveMoney(),

  frequency: {
    type: String,
    enum: [
      "DAILY",
      "ALTERNATE_DAYS",
      "WEEKLY",
      "MONTHLY",
      "CUSTOM_DAYS"
    ],
    required: true
  },

  deliveryDays: {
    type: [Number],
    default: [],
    validate: {
      validator: days =>
        days.length <= 7 &&
        new Set(days).size === days.length &&
        days.every(day =>
          Number.isInteger(day) &&
          day >= 0 && day <= 6
        ),
      message: "Invalid delivery days."
    }
  },

  timezone: {
    type: String,
    enum: ["Asia/Kolkata"],
    default: "Asia/Kolkata",
    immutable: true
  },

  startDate: {
    type: Date,
    required: true
  },

  endDate: {
    type: Date,
    default: null
  },

  nextDeliveryAt: {
    type: Date,
    default: null
  },

  status: {
    type: String,
    enum: [
      "DRAFT",
      "ACTIVE",
      "PAUSED",
      "CANCELLED",
      "EXPIRED"
    ],
    default: "DRAFT"
  },

  paymentMode: {
    type: String,
    enum: ["PER_DELIVERY"],
    default: "PER_DELIVERY",
    immutable: true
  },

  paymentMethod: {
    type: String,
    enum: ["COD"],
    default: "COD"
  }

}, {
  timestamps: true,
  optimisticConcurrency: true,
  strict: "throw"
});

schema.pre("validate", function() {

  if (this.pricingMode === "FIXED") {
    if (this.department !== "Kitchen") {
      this.invalidate("pricingMode",
        "Fixed pricing is limited to Kitchen.");
    }

    if (!Number.isSafeInteger(this.agreedUnitPaise) ||
        this.agreedUnitPaise <= 0) {
      this.invalidate("agreedUnitPaise",
        "Agreed price is required.");
    }

    if (this.maximumUnitPaise !== null) {
      this.invalidate("maximumUnitPaise",
        "Price limit is only for dynamic pricing.");
    }
  }

  if (this.pricingMode === "DYNAMIC" &&
      this.agreedUnitPaise !== null) {
    this.invalidate("agreedUnitPaise",
      "Dynamic plans cannot have an agreed fixed price.");
  }

  if (this.endDate && this.startDate &&
      this.endDate < this.startDate) {
    this.invalidate("endDate",
      "End date cannot precede start date.");
  }

  if (this.frequency === "CUSTOM_DAYS" &&
      !this.deliveryDays.length) {
    this.invalidate("deliveryDays",
      "Select at least one delivery day.");
  }

  if (this.frequency !== "CUSTOM_DAYS" &&
      this.deliveryDays.length) {
    this.invalidate("deliveryDays",
      "Delivery days require custom frequency.");
  }

  if (this.enrollment) {
    const e=this.enrollment;
    if (e.quotedUnitPaise > e.regularUnitPaise ||
        e.productSubtotalPaise !== e.quotedUnitPaise*this.quantity ||
        e.estimatedProductSubtotalPaise !== e.productSubtotalPaise*e.requestedDeliveries ||
        !Number.isSafeInteger(e.estimatedProductSubtotalPaise) ||
        (this.pricingMode==="FIXED" && this.agreedUnitPaise!==e.quotedUnitPaise)) {
      this.invalidate("enrollment","Invalid draft price snapshot.");
    }
    if (!this.isNew && ["quantity","frequency","deliveryDays","startDate","endDate","maximumUnitPaise","paymentMethod"].some(path=>this.isModified(path))) {
      this.invalidate("enrollment","Draft terms cannot be modified; create a new draft.");
    }
  }

  if (this.status !== "DRAFT") {
    this.invalidate("status",
      "Subscription activation is not available yet.");
  }

  if (this.nextDeliveryAt !== null) {
    this.invalidate("nextDeliveryAt",
      "Delivery scheduling is not available yet.");
  }

});

schema.index({customerId:1,"enrollment.requestId":1},{
  name:"unique_subscription_draft_request",unique:true,
  partialFilterExpression:{"enrollment.requestId":{$type:"string"}}
});

schema.index({
  customerId: 1,
  status: 1,
  createdAt: -1
});

schema.index({
  organizationId: 1,
  branchId: 1,
  status: 1
});

schema.index({
  status: 1,
  nextDeliveryAt: 1
});

module.exports =
  mongoose.models.Subscription ||
  mongoose.model("Subscription", schema);
