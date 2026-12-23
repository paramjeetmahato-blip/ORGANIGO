const mongoose = require("mongoose");

const kitchenProfileSchema = new mongoose.Schema({
  organizationId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Organization",
    required: true,
    immutable: true
  },

  branchId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Branch",
    required: true,
    immutable: true,
    unique: true
  },

  services: {
    type: [{
      type: String,
      enum: [
        "RESTAURANT",
        "SCHOOL_TIFFIN",
        "OFFICE_LUNCH",
        "BREAKFAST",
        "MEALS",
        "SALADS",
        "JUICES"
      ]
    }],
    default: [],
    validate: {
      validator: values =>
        new Set(values).size === values.length,
      message: "Duplicate kitchen services."
    }
  },

  acceptsOneTimeOrders: {
    type: Boolean,
    default: false
  },

  acceptsSubscriptions: {
    type: Boolean,
    default: false
  },

  acceptingOrders: {
    type: Boolean,
    default: false
  },

  preparationMinutes: {
    type: Number,
    default: 30,
    min: 1,
    max: 1440,
    validate: Number.isInteger
  },

  dailyMealCapacity: {
    type: Number,
    default: 0,
    min: 0,
    max: 100000,
    validate: Number.isInteger
  },

  isActive: {
    type: Boolean,
    default: false
  }
}, {
  timestamps: true,
  optimisticConcurrency: true,
  strict: "throw"
});

kitchenProfileSchema.index({
  organizationId: 1,
  isActive: 1
});

module.exports =
  mongoose.models.KitchenProfile ||
  mongoose.model("KitchenProfile", kitchenProfileSchema);
