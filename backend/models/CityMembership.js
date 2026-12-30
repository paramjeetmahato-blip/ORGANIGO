const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  cityId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "City",
    required: true
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },
  role: {
    type: String,
    enum: ["OPERATIONS_MANAGER"],
    required: true
  },
  status: {
    type: String,
    enum: ["ACTIVE", "SUSPENDED"],
    default: "SUSPENDED"
  },
  assignedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  }
}, { timestamps: true });

schema.index(
  { cityId: 1, userId: 1 },
  { unique: true }
);

schema.index({ userId: 1, status: 1 });

module.exports =
  mongoose.models.CityMembership ||
  mongoose.model("CityMembership", schema);
