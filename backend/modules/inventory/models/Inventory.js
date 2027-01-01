const mongoose = require("mongoose");

// =====================================
// INVENTORY SCHEMA
// =====================================

const inventorySchema = new mongoose.Schema(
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

    // Variant Reference (Optional)
    variantId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },

    // Available Stock in Base Unit
    quantityOnHand: {
      type: Number,
      default: 0,
      min: 0,
    },

    // Stock Unit
    stockUnit: {
      type: String,
      enum: ["GRAM", "MILLILITRE", "PIECE"],
      required: true,
    },

    // Low Stock Alert Threshold
    lowStockThreshold: {
      type: Number,
      default: 500,
      min: 0,
    },

    // Reorder Quantity Suggestion
    reorderQuantity: {
      type: Number,
      default: 0,
      min: 0,
    },

    // Inventory Status
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

// =====================================
// INDEXES
// =====================================

// Unique inventory per organization,
// branch, product and variant
inventorySchema.index(
  {
    organizationId: 1,
    branchId: 1,
    productId: 1,
    variantId: 1,
  },
  {
    unique: true,
  }
);

// Organization-wise inventory search
inventorySchema.index({
  organizationId: 1,
  branchId: 1,
  isActive: 1,
});

// Low stock search
inventorySchema.index({
  organizationId: 1,
  branchId: 1,
  quantityOnHand: 1,
});

// =====================================
// EXPORT MODEL
// =====================================

const {expose}=require("../../../utils/businessId");
expose(inventorySchema,"inventory");
// V146_SCALABLE_QUERY_INDEX
inventorySchema.index(
  {"branchId":1,"isActive":1,"productId":1,"variantId":1},
  {name:"marketplace_inventory_lookup"}
);

module.exports =
  mongoose.models.Inventory ||
  mongoose.model("Inventory", inventorySchema);