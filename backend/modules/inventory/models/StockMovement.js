const mongoose = require("mongoose");

// =====================================
// STOCK MOVEMENT SCHEMA
// =====================================

const stockMovementSchema = new mongoose.Schema(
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

    // Movement Type
    movementType: {
      type: String,
      enum: [
        "OPENING_STOCK",
        "PURCHASE",
        "PURCHASE_RETURN",
        "ORDER",
        "ORDER_CANCELLATION",
        "RETURN",
        "DAMAGE",
        "EXPIRY",
        "ADJUSTMENT_IN",
        "ADJUSTMENT_OUT",
        "TRANSFER_IN",
        "TRANSFER_OUT",
      ],
      required: true,
    },

    // Quantity Change in Base Unit
    quantity: {
      type: Number,
      required: true,
      min: 0.000001,
    },

    // Stock Before Movement
    previousStock: {
      type: Number,
      required: true,
      min: 0,
    },

    // Stock After Movement
    newStock: {
      type: Number,
      required: true,
      min: 0,
    },

    // Stock Unit
    stockUnit: {
      type: String,
      enum: ["GRAM", "MILLILITRE", "PIECE"],
      required: true,
    },

    // Reference Information
    referenceType: {
      type: String,
      enum: [
        "PURCHASE",
        "ORDER",
        "RETURN",
        "TRANSFER",
        "MANUAL",
      ],
      default: "MANUAL",
    },

    referenceId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },

    // Branch Transfer Destination
    destinationBranchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Branch",
      default: null,
    },

    // User Who Performed Movement
    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    // Additional Details
    reason: {
      type: String,
      trim: true,
      default: "",
    },

    notes: {
      type: String,
      trim: true,
      default: "",
    },
  },
  {
    timestamps: true,
  }
);

// =====================================
// INDEXES
// =====================================

stockMovementSchema.index({
  organizationId: 1,
  branchId: 1,
  createdAt: -1,
});

stockMovementSchema.index({
  organizationId: 1,
  productId: 1,
  createdAt: -1,
});

stockMovementSchema.index({
  referenceType: 1,
  referenceId: 1,
});

// =====================================
// EXPORT MODEL
// =====================================

module.exports =
  mongoose.models.StockMovement ||
  mongoose.model("StockMovement", stockMovementSchema);