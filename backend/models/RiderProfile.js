const mongoose = require("mongoose");

const riderProfileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },

    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      index: true,
    },

    branchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Branch",
      required: true,
      index: true,
    },

    profilePhoto: {
      type: String,
      default: "",
    },

    vehicleType: {
      type: String,
      enum: ["BIKE", "SCOOTER", "ELECTRIC_BIKE", "ELECTRIC_SCOOTER", "CYCLE", "E_CYCLE", "OTHER"],
      required: true,
    },

    vehicleNumber: {
      type: String,
      trim: true,
      uppercase: true,
      default: "",
    },

    registrationCategory: {
      type: String,
      enum: ["REGISTERED", "EXEMPT", "UNCLASSIFIED"],
      default: "UNCLASSIFIED",
    },

    drivingLicenceNumber: {
      type: String,
      trim: true,
      uppercase: true,
      maxlength: 30,
      default: "",
      select: false,
    },

    drivingLicenceExpiry: {
      type: Date,
      default: null,
      select: false,
    },

    verificationStatus: {
      type: String,
      enum: ["PENDING", "VERIFIED", "REJECTED"],
      default: "PENDING",
    },

    accountStatus: {
      type: String,
      enum: ["PENDING", "ACTIVE", "SUSPENDED"],
      default: "PENDING",
    },

    dutyStatus: {
      type: String,
      enum: ["ONLINE", "OFFLINE"],
      default: "OFFLINE",
    },

    lastLocation: {
      latitude: {
        type: Number,
        min: -90,
        max: 90,
        default: null,
      },

      longitude: {
        type: Number,
        min: -180,
        max: 180,
        default: null,
      },

      updatedAt: {
        type: Date,
        default: null,
      },
    },

    joinedAt: {
      type: Date,
      default: Date.now,
    },

    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    approvedAt: {
      type: Date,
      default: null,
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },

  {
    timestamps: true,
  }
);

riderProfileSchema.index({
  organizationId: 1,
  branchId: 1,
  accountStatus: 1,
  dutyStatus: 1,
});

module.exports =
  mongoose.models.RiderProfile ||
  mongoose.model("RiderProfile", riderProfileSchema);
