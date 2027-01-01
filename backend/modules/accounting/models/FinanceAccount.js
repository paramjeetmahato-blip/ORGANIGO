const mongoose = require("mongoose");
const groups = require("../config/ledgerGroups");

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
  group: { type: String, enum: Object.values(groups).flat(), immutable: true },
  statusVersion: { type: Number, default: 0, min: 0, validate: Number.isSafeInteger },
  createdBy: { type: mongoose.Schema.Types.ObjectId, immutable: true },
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true,
  strict: "throw"
});

schema.pre("validate", function () {
  if (this.companyId && (!/^9[0-9]{7}$/.test(this.code) ||
      !Object.hasOwn(groups,this.type) || !groups[this.type].includes(this.group))) {
    this.invalidate("group", "Invalid company ledger classification.");
  }
});

module.exports =
  mongoose.models.FinanceAccount ||
  mongoose.model("FinanceAccount", schema);
