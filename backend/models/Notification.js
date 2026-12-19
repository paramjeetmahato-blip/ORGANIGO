const mongoose = require("mongoose");

const notificationSchema = new mongoose.Schema(
  {
    recipientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      default: null
    },

    branchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Branch",
      default: null
    },

    category: {
      type: String,
      enum: [
        "ORDER",
        "INVENTORY",
        "PAYMENT",
        "REFUND",
        "SETTLEMENT",
        "SUBSCRIPTION",
        "KITCHEN",
        "DELIVERY",
        "SECURITY",
        "SYSTEM"
      ],
      required: true
    },

    priority: {
      type: String,
      enum: ["LOW", "MEDIUM", "HIGH", "CRITICAL"],
      default: "MEDIUM"
    },

    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120
    },

    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500
    },

    eventKey: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200
    },

    referenceId: {
      type: String,
      default: "",
      maxlength: 100
    },

    readAt: {
      type: Date,
      default: null
    },

    archivedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true,
    strict: "throw"
  }
);

notificationSchema.index(
  { recipientId: 1, eventKey: 1 },
  { unique: true }
);

notificationSchema.index({
  recipientId: 1,
  archivedAt: 1,
  readAt: 1,
  createdAt: -1
});

notificationSchema.index({
  organizationId: 1,
  branchId: 1,
  createdAt: -1
});

module.exports =
  mongoose.models.Notification ||
  mongoose.model("Notification", notificationSchema);
