const mongoose = require("mongoose");
const defaults = require("../config/brandDefaults.json");

const fields = Object.fromEntries(Object.keys(defaults).map(key => [key, String]));
const schema = new mongoose.Schema({
  _id: { type: Number, required: true, min: 1 },
  config: { type: new mongoose.Schema(fields, { _id: false, strict: "throw" }), required: true },
  actor: { type: mongoose.Schema.Types.ObjectId, required: true, ref: "User" },
  restoredFrom: Number,
  createdAt: { type: Date, default: Date.now }
}, { strict: "throw", versionKey: false });
module.exports = mongoose.model("BrandRevision", schema);
