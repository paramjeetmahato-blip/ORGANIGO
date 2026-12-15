const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true },
  branchId: { type: mongoose.Schema.Types.ObjectId, ref: "Branch", required: true },
  role: { type: String, enum: ["PARTNER_ADMIN", "FRANCHISE_ADMIN", "STORE_MANAGER", "INVENTORY_MANAGER", "ORDER_MANAGER"], required: true },
  status: { type: String, enum: ["PENDING", "ACTIVE", "SUSPENDED"], default: "PENDING" },
  approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  approvedAt: { type: Date, default: null }
}, { timestamps: true });

schema.index({ userId: 1, branchId: 1 }, { unique: true });
schema.index({ organizationId: 1, branchId: 1, status: 1 });

module.exports = mongoose.models.StoreMembership || mongoose.model("StoreMembership", schema);
