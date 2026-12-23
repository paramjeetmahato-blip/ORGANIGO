const express = require("express");
const mongoose = require("mongoose");
const { protect, authorize } = require("../middleware/auth");
const router = express.Router();

const Registration = mongoose.model("PublicRegistration", new mongoose.Schema({
  _id: String,
  business: { type: String, maxlength: 160 },
  gstin: { type: String, maxlength: 15 },
  fssai: { type: String, maxlength: 14 },
  other: { type: String, maxlength: 250 },
}, { timestamps: true }));

const fields = ["business", "gstin", "fssai", "other"];
function visible(record) {
  return Object.fromEntries(fields.map(key => [key, record?.[key] || ""]));
}

router.get("/", async (req, res) => {
  res.set("Cache-Control", "no-store");
  res.json(visible(await Registration.findById("organigo").lean()));
});

router.put("/", protect, authorize("superadmin"), async (req, res) => {
  if (!fields.every(key => typeof req.body?.[key] === "string")) {
    return res.status(400).json({ message: "Incomplete registration form." });
  }
  const data = Object.fromEntries(fields.map(key => [key, req.body[key].trim()]));
  data.gstin = data.gstin.toUpperCase();
  if (data.gstin && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/.test(data.gstin)) {
    return res.status(400).json({ message: "Check the 15-character GSTIN." });
  }
  if (data.fssai && !/^[0-9]{14}$/.test(data.fssai)) {
    return res.status(400).json({ message: "Enter a 14-digit FSSAI number." });
  }
  if (data.business.length > 160 || data.other.length > 250) {
    return res.status(400).json({ message: "Business or licence details are too long." });
  }
  const saved = await Registration.findByIdAndUpdate("organigo", { $set: data },
    { upsert: true, returnDocument: "after", runValidators: true });
  res.json(visible(saved));
});

module.exports = router;
