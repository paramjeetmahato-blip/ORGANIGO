const mongoose = require("mongoose");

const adminSessionSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
    index: true
  },
  role: {
    type: String,
    enum: ["superadmin", "admin"],
    immutable: true
  },

  portal: {
    type: String,
    enum: ["super-admin", "operations", "partner", "franchise"],
    immutable: true
  },

  sessionId: {
    type: String,
    required: true,
    unique: true
  },
  lastActivityAt: {
    type: Date,
    required: true
  },
  expiresAt: {
    type: Date,
    required: true
  },
  revokedAt: {
    type: Date,
    default: null
  },
  userAgent: {
    type: String,
    maxlength: 512,
    default: ""
  },
  ipAddress: {
    type: String,
    maxlength: 128,
    default: ""
  }
}, {
  timestamps: true
});

adminSessionSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0 }
);

adminSessionSchema.index({
  userId: 1,
  revokedAt: 1
});

module.exports = mongoose.model(
  "AdminSession",
  adminSessionSchema
);
