const mongoose = require("mongoose");

const securityAuditSchema = new mongoose.Schema({
  actorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    default: null
  },

  actorRole: {
    type: String,
    enum: ["superadmin", "admin", "rider", "system", "unknown"],
    default: "unknown"
  },

  event: {
    type: String,
    required: true,
    enum: [
      "LOGIN_SUCCESS",
      "LOGIN_FAILED",
      "AUTHENTICATOR_FAILED",
      "LOGOUT",
      "SESSION_EXPIRED",
      "DEVICE_REVOKED",
      "LOGOUT_ALL",
      "PASSWORD_CHANGED",
      "PERMISSION_CHANGED",
      "SETTINGS_CHANGED",
      "CUSTOMER_BLOCKED",
      "CUSTOMER_UNBLOCKED",
      "RECOVERY_USED",
      "NEW_DEVICE_LOGIN",
      "ORGANIZATION_APPROVED",
      "ORGANIZATION_REJECTED",
      "ORGANIZATION_SUSPENDED",
      "ORGANIZATION_REACTIVATED",
      "ORGANIZATION_PROFILE_UPDATED",
      "COMPANY_DRAFT_SAVED",
      "COMPANY_CREATED",
      "COMPANY_SETTINGS_UPDATED",
      "COMPANY_OWNERSHIP_UPDATED",
      "COMPANY_ENTRY_POSTED",
      "COMPANY_ENTRY_REVERSED",
      "COMPANY_PERIOD_LOCKED",
      "COMPANY_PERIOD_REOPENED",
      "COMPANY_SUPPLIER_CREATED",
      "COMPANY_PURCHASE_DRAFT_CREATED",
      "COMPANY_GOODS_RECEIVED",
      "COMPANY_PROOF_DOWNLOADED",
      "OWNERSHIP_DOCUMENT_DOWNLOADED",
      "COMPLIANCE_RECORD_SAVED",
      "COMPLIANCE_CERTIFICATE_SAVED",
      "COMPLIANCE_CERTIFICATE_DOWNLOADED",
      "STORE_PROFILE_UPDATED",
      "BRANCH_CITY_ASSIGNED",
      "CITY_ACTIVATED",
      "CITY_SUSPENDED",
      "CITY_MANAGER_ASSIGNED",
      "CITY_MANAGER_ACTIVATED",
      "CITY_MANAGER_SUSPENDED",
      "KITCHEN_PROFILE_UPDATED",
      "SUBSCRIPTION_OFFER_UPDATED",
      "WEBSITE_CONTENT_PUBLISHED",
      "WEBSITE_CONTENT_DRAFT_SAVED",
      "WEBSITE_CONTENT_RESTORED"
    ]
  },

  outcome: {
    type: String,
    enum: ["SUCCESS", "FAILURE", "BLOCKED"],
    required: true
  },

  severity: {
    type: String,
    enum: ["INFO", "WARNING", "CRITICAL"],
    default: "INFO"
  },

  reasonCode: {
    type: String,
    maxlength: 80,
    default: ""
  },

  ipAddress: {
    type: String,
    maxlength: 128,
    default: ""
  },

  userAgent: {
    type: String,
    maxlength: 512,
    default: ""
  },

  targetId: {
    type: mongoose.Schema.Types.ObjectId,
    default: null
  },

  createdAt: {
    type: Date,
    default: Date.now,
    immutable: true
  }

}, {
  versionKey: false,
  strict: "throw"
});

securityAuditSchema.index({
  actorId: 1,
  createdAt: -1
});

securityAuditSchema.index({
  event: 1,
  createdAt: -1
});

securityAuditSchema.index({
  severity: 1,
  createdAt: -1
});

// Proposed retention: 365 days.
securityAuditSchema.index(
  { createdAt: 1 },
  { expireAfterSeconds: 365 * 24 * 60 * 60 }
);

module.exports = mongoose.model(
  "SecurityAudit",
  securityAuditSchema
);
