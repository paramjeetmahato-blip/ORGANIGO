const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  code: {
    type: String,
    required: true,
    unique: true,
    immutable: true,
    match: /^[0-9]{4,8}$/
  },
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 120
  },
  type: {
    type: String,
    required: true,
    immutable: true,
    enum: [
      "ASSET",
      "LIABILITY",
      "EQUITY",
      "REVENUE",
      "EXPENSE"
    ]
  },
  companyId: { type: mongoose.Schema.Types.ObjectId, immutable: true },
  nameKey: { type: String, maxlength: 80, immutable: true },
  group: { type: String, enum: ["OTHER_INCOME","OPERATING_REVENUE","OPERATING_EXPENSE","OTHER_EXPENSE"], immutable: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, immutable: true },
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true,
  strict: "throw"
});

module.exports =
  mongoose.models.FinanceAccount ||
  mongoose.model("FinanceAccount", schema);
