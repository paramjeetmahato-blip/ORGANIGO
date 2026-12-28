const mongoose = require("mongoose");
const normalizeProductName = require("../utils/normalizeProductName");
const { validateImage } = require("../utils/productImages");

const schema = new mongoose.Schema({
  department: {type:String,enum:["Fresh","Kitchen","Mart","Unassigned"],default:"Unassigned"},
  mediaType: {type:String,enum:["Product","Category","Banner","Restaurant cover"],default:"Product",immutable:true},
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 150
  },

  aliases: {
    type: [String],
    default: [],
    validate: value => value.length <= 30
  },

  allowQuantityMatch: {
    type: Boolean,
    default: false
  },

  searchKeys: {
    type: [String],
    required: true
  },

  images: {
    type: [String],
    required: true,
    validate: {
      validator: value => {
        if (value.length < 1 || value.length > 4) return false;

        try {
          // V1483_IMAGE_STORAGE_GUARD
          if(value.some(image =>
            typeof image !== "string" ||
            /^data:/i.test(image.trim())
          )) return false;

          value.forEach(validateImage);
          return new Set(value).size === value.length;
        } catch {
          return false;
        }
      },
      message: "Provide one to four valid images."
    }
  },

  categoryId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Category",
    default: null
  },

  subCategoryId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Category",
    default: null
  },

  isActive: {
    type: Boolean,
    default: true
  },

  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },

  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  }
}, {
  timestamps: true
});

schema.pre("validate", function () {
  this.searchKeys = [...new Set(
    [this.name, ...this.aliases]
      .map(normalizeProductName)
      .filter(Boolean)
      .map(key=>this.mediaType==="Product"?key:this.mediaType+":"+key)
  )];

  if (!this.searchKeys.length) {
    this.invalidate("name", "Valid product name required.");
  }
});

schema.index({ searchKeys: 1 }, { unique: true });
schema.index({ isActive: 1, name: 1 });

module.exports =
  mongoose.models.ProductImageLibrary ||
  mongoose.model("ProductImageLibrary", schema);
