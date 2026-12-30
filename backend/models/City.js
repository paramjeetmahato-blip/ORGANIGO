const mongoose = require("mongoose");

const citySchema = new mongoose.Schema({
  cityCode: {
    type: String,
    required: true,
    unique: true,
    uppercase: true,
    trim: true,
    match: /^[A-Z0-9_-]{2,40}$/
  },
  cityName: {
    type: String,
    required: true,
    trim: true,
    maxlength: 80
  },
  district: {
    type: String,
    required: true,
    trim: true
  },
  state: {
    type: String,
    required: true,
    trim: true
  },
  country: {
    type: String,
    default: "India"
  },
  status: {
    type: String,
    enum: ["PLANNED", "ACTIVE", "SUSPENDED"],
    default: "PLANNED"
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  }
}, { timestamps: true });

citySchema.index({ status: 1, state: 1 });

module.exports =
  mongoose.models.City ||
  mongoose.model("City", citySchema);
