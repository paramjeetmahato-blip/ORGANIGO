const mongoose = require("mongoose");

// =====================================
// INVENTORY ALERT SCHEMA
// =====================================

const inventoryAlertSchema = new mongoose.Schema(
  {
    // Organization Reference
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
    },

    // Branch Reference
    branchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Branch",
      required: true,
    },

    // Product Reference
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },

    // Variant Reference
    variantId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },

    // Alert Type
    alertType: {
      type: String,
      enum: [
        "LOW_STOCK",
        "OUT_OF_STOCK",
        "CRITICAL_STOCK",
        "EXPIRY",
        "DAMAGED_STOCK",
      ],
      required: true,
    },

    // Stock Information
    currentStock: {
      type: Number,
      required: true,
      min: 0,
    },

    threshold: {
      type: Number,
      default: 0,
      min: 0,
    },

    stockUnit: {
      type: String,
      enum: ["GRAM", "MILLILITRE", "PIECE"],
      required: true,
    },

    // Alert Priority
    priority: {
      type: String,
      enum: ["LOW", "MEDIUM", "HIGH", "CRITICAL"],
      default: "MEDIUM",
    },

    // Alert Status
    status: {
      type: String,
      enum: ["UNREAD", "READ", "RESOLVED"],
      default: "UNREAD",
    },

    // Alert Message
    message: {
      type: String,
      trim: true,
      default: "",
    },

    // Resolution Information
    resolvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    resolvedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// =====================================
// INDEXES
// =====================================

inventoryAlertSchema.index({
  organizationId: 1,
  branchId: 1,
  status: 1,
  createdAt: -1,
});

inventoryAlertSchema.index({
  organizationId: 1,
  productId: 1,
  alertType: 1,
});

// =====================================
// EXPORT MODEL
// =====================================

module.exports =
  mongoose.models.InventoryAlert ||
  mongoose.model("InventoryAlert", inventoryAlertSchema);