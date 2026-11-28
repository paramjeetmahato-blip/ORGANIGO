const mongoose = require("mongoose");

// =====================================
// PURCHASE ITEM SCHEMA
// =====================================

const purchaseItemSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },

    variantId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },

    productName: {
      type: String,
      required: true,
      trim: true,
    },

    quantity: {
      type: Number,
      required: true,
      min: 0.000001,
    },

    unit: {
      type: String,
      required: true,
      trim: true,
    },

    baseQuantity: {
      type: Number,
      required: true,
      min: 0.000001,
    },

    baseUnit: {
      type: String,
      enum: ["GRAM", "MILLILITRE", "PIECE"],
      required: true,
    },

    purchaseRate: {
      type: Number,
      required: true,
      min: 0,
    },

    totalAmount: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  {
    _id: true,
  }
);

// =====================================
// PURCHASE SCHEMA
// =====================================

const purchaseSchema = new mongoose.Schema(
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

    // Supplier Reference
    supplierId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Supplier",
      required: true,
    },

    // Purchase Information
    purchaseNumber: {
      type: String,
      required: true,
      trim: true,
    },

    invoiceNumber: {
      type: String,
      trim: true,
      default: "",
    },

    purchaseDate: {
      type: Date,
      default: Date.now,
    },

    items: {
      type: [purchaseItemSchema],
      validate: {
        validator: function (items) {
          return items.length > 0;
        },
        message: "Purchase must contain at least one item.",
      },
    },

    // Financial Information
    subtotal: {
      type: Number,
      required: true,
      min: 0,
    },

    discount: {
      type: Number,
      default: 0,
      min: 0,
    },

    taxAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    transportCharge: {
      type: Number,
      default: 0,
      min: 0,
    },

    otherCharges: {
      type: Number,
      default: 0,
      min: 0,
    },

    totalAmount: {
      type: Number,
      required: true,
      min: 0,
    },

    // Payment Information
    paidAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    dueAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    paymentMethod: {
      type: String,
      enum: [
        "CASH",
        "UPI",
        "BANK_TRANSFER",
        "CARD",
        "CREDIT",
        "OTHER",
      ],
      default: "CASH",
    },

    paymentStatus: {
      type: String,
      enum: [
        "UNPAID",
        "PARTIAL",
        "PAID",
      ],
      default: "UNPAID",
    },

    // Purchase Status
    status: {
      type: String,
      enum: [
        "DRAFT",
        "RECEIVED",
        "CANCELLED",
      ],
      default: "DRAFT",
    },

    // Additional Information
    notes: {
      type: String,
      trim: true,
      default: "",
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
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

purchaseSchema.index(
  {
    organizationId: 1,
    purchaseNumber: 1,
  },
  {
    unique: true,
  }
);

purchaseSchema.index({
  organizationId: 1,
  branchId: 1,
  purchaseDate: -1,
});

purchaseSchema.index({
  organizationId: 1,
  supplierId: 1,
});

// =====================================
// EXPORT MODEL
// =====================================

module.exports =
  mongoose.models.Purchase ||
  mongoose.model("Purchase", purchaseSchema);