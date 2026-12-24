const mongoose = require("mongoose");
const ref = (model) => ({ type: mongoose.Schema.Types.ObjectId, ref: model, required: true });
const money = () => ({ type: Number, required: true, min: 0, validate: Number.isSafeInteger });
const schema = new mongoose.Schema({
  organizationId: ref("Organization"),
  branchId: ref("Branch"),
  productId: ref("Product"),
  variantId: { type: mongoose.Schema.Types.ObjectId, default: null },
  packs: [{bulkMin:Number,bulkOffPaise:Number,style:String,grams:Number,yieldPercent:Number,basePaise:Number,feePaise:Number,packagingPaise:Number,labourPaise:Number,minutes:Number}],
  purchasePaise: { ...money(), select: false },
  mrpPaise: money(),
  sellingPaise: { ...money(), validate: { validator(value) { return Number.isSafeInteger(value) && value <= this.mrpPaise; }, message: "Selling price must not exceed MRP" } },
  currency: { type: String, enum: ["INR"], default: "INR", immutable: true },
  isActive: { type: Boolean, default: true },
  updatedBy: ref("User"),
}, { timestamps: true });
schema.index({"packs._id":1},{sparse:true});
schema.index({ organizationId: 1, branchId: 1, productId: 1, variantId: 1 }, { unique: true });
// V146_SCALABLE_QUERY_INDEX
schema.index(
  {"branchId":1,"isActive":1,"productId":1,"variantId":1},
  {name:"marketplace_price_lookup"}
);

module.exports = mongoose.models.StorePrice || mongoose.model("StorePrice", schema);
