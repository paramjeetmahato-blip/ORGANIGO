const mongoose = require("mongoose");

// =====================================
// ORGANIZATION MEMBER SCHEMA
// =====================================

const organizationMemberSchema = new mongoose.Schema(
  {
    // ORGANIZATION
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      index: true,
    },

    // USER
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    // MEMBER ROLE
    role: {
      type: String,
      enum: [
        "OWNER",
        "GENERAL_MANAGER",
        "STORE_MANAGER",
        "ORDER_MANAGER",
        "INVENTORY_MANAGER",
        "PRODUCT_MANAGER",
        "SALES_MANAGER",
        "PACKING_STAFF",
        "DELIVERY_MANAGER",
        "CUSTOM",
        "ACCOUNTANT",
        "CUSTOMER_SUPPORT",
        "DELIVERY_RIDER",
      ],
      required: true,
    },

    // BRANCH ACCESS
    accessScope: {
      type: String,
      enum: ["ALL_BRANCHES", "SELECTED_BRANCHES"],
      default: "ALL_BRANCHES",
    },

    branchIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Branch",
      },
    ],

    // PERMISSION MODE
    permissionMode: {
      type: String,
      enum: ["DEFAULT", "CUSTOM"],
      default: "DEFAULT",
    },

    // CUSTOM PERMISSIONS
    permissions: [
      {
        type: String,
        enum: [
          "MANAGE_ORGANIZATION",
          "MANAGE_BRANCHES",
          "MANAGE_EMPLOYEES",
          "VIEW_ORDERS",
          "MANAGE_ORDERS",
          "MANAGE_SUPPORT",
          "SEND_PUSH",
          "VIEW_PACKING",
          "MANAGE_PACKING",
          "VIEW_PRODUCTS",
          "MANAGE_PRODUCTS",
          "VIEW_INVENTORY",
          "MANAGE_INVENTORY",
          "VIEW_PURCHASES",
          "MANAGE_PURCHASES",
          "MANAGE_VENDORS",
          ...require("../config/organizationPermissions").VENDOR_PERMISSIONS,
          "VIEW_SUPPLIERS",
          "MANAGE_SUPPLIERS",
          "VIEW_ACCOUNTS",
          "MANAGE_ACCOUNTS",
          "VIEW_REPORTS",
          "MANAGE_DELIVERY",
        ],
      },
    ],

    // MEMBERSHIP STATUS
    status: {
      type: String,
      enum: ["INVITED", "ACTIVE", "SUSPENDED"],
      default: "ACTIVE",
    },

    // INVITATION DETAILS
    invitedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    joinedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

// =====================================
// INDEXES
// =====================================

// One user can have only one membership
// inside one organization.

organizationMemberSchema.index(
  {
    organizationId: 1,
    userId: 1,
  },
  {
    unique: true,
  }
);

// Organization employee lookup
organizationMemberSchema.index({
  organizationId: 1,
  status: 1,
  role: 1,
});

// User's organization lookup
organizationMemberSchema.index({
  userId: 1,
  status: 1,
});

// =====================================
// EXPORT MODEL
// =====================================

module.exports =
  mongoose.models.OrganizationMember ||
  mongoose.model("OrganizationMember", organizationMemberSchema);