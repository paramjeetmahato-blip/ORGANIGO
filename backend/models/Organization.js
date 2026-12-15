const mongoose = require("mongoose");

// =====================================
// ORGANIZATION SCHEMA
// =====================================

const organizationSchema = new mongoose.Schema(
  {
    // Basic Information
    organizationCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },

    businessName: {
      type: String,
      required: true,
      trim: true,
    },

    legalName: {
      type: String,
      trim: true,
      default: "",
    },

    businessType: {
      type: String,
      enum: [
        "GROCERY",
        "SUPERMARKET",
        "MALL",
        "FRUIT_VEGETABLE",
        "DAIRY",
        "BAKERY",
        "RESTAURANT",
        "OTHER",
      ],
      default: "GROCERY",
    },

    // Organization Owner
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    // Contact Details
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: "",
    },

    phone: {
      type: String,
      trim: true,
      default: "",
    },

    // Business Address
    address: {
      addressLine: { type: String, default: "" },
      city: { type: String, default: "" },
      district: { type: String, default: "" },
      state: { type: String, default: "" },
      country: { type: String, default: "India" },
      pincode: { type: String, default: "" },
    },

    // SaaS / Marketplace Settings
    platformType: {
      type: String,
      enum: ["SAAS", "MARKETPLACE", "HYBRID"],
      default: "HYBRID",
    },

    marketplaceEnabled: {
      type: Boolean,
      default: false,
    },

    onlineStoreEnabled: {
      type: Boolean,
      default: true,
    },

    // Business Approval
    approvalStatus: {
      type: String,
      enum: ["PENDING", "APPROVED", "REJECTED", "SUSPENDED"],
      default: "PENDING",
    },

    // Organization Status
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

organizationSchema.index({
  ownerId: 1,
  isActive: 1,
});

// =====================================
// EXPORT MODEL
// =====================================

const {expose}=require("../utils/businessId");
expose(organizationSchema,"organization");
module.exports =
  mongoose.models.Organization ||
  mongoose.model("Organization", organizationSchema);