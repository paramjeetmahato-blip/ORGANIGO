const mongoose = require("mongoose");

// =====================================
// SUPPLIER SCHEMA
// =====================================

const supplierSchema = new mongoose.Schema(
  {
    // Organization Reference
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
    },

    // Exact request identity for controlled procurement registration. Legacy suppliers remain valid.
    procurementFingerprint: { type: String, select: false, immutable: true, match: /^[a-f0-9]{64}$/ },

    // Supplier Information
    supplierCode: {
      type: String,
      trim: true,
      uppercase: true,
      default: "",
    },

    supplierName: {
      type: String,
      required: true,
      trim: true,
    },

    supplierType: {
      type: String,
      enum: [
        "WHOLESALER",
        "FARMER",
        "DISTRIBUTOR",
        "MANUFACTURER",
        "LOCAL_VENDOR",
        "OTHER",
      ],
      default: "OTHER",
    },

    // Contact Details
    phone: {
      type: String,
      trim: true,
      default: "",
    },

    alternatePhone: {
      type: String,
      trim: true,
      default: "",
    },

    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: "",
    },

    // Address
    address: {
      addressLine: {
        type: String,
        default: "",
      },

      city: {
        type: String,
        default: "",
      },

      district: {
        type: String,
        default: "",
      },

      state: {
        type: String,
        default: "",
      },

      pincode: {
        type: String,
        default: "",
      },
    },

    // Business Details
    gstNumber: {
      type: String,
      trim: true,
      uppercase: true,
      default: "",
    },

    // Payment Information
    openingBalance: {
      type: Number,
      default: 0,
    },

    paymentTerms: {
      type: String,
      enum: [
        "IMMEDIATE",
        "7_DAYS",
        "15_DAYS",
        "30_DAYS",
        "CUSTOM",
      ],
      default: "IMMEDIATE",
    },

    // Notes
    notes: {
      type: String,
      trim: true,
      default: "",
    },

    // Status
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

supplierSchema.index({
  organizationId: 1,
  supplierName: 1,
});

supplierSchema.index({
  organizationId: 1,
  isActive: 1,
});

// =====================================
// EXPORT MODEL
// =====================================

const {expose}=require("../utils/businessId");
expose(supplierSchema,"supplier");
module.exports =
  mongoose.models.Supplier ||
  mongoose.model("Supplier", supplierSchema);
