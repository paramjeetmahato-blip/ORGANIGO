const mongoose = require("mongoose");

// =====================================
// BULK PRICE TIERS
// =====================================

const bulkPriceTierSchema = new mongoose.Schema(
  {
    minQuantity: {
      type: Number,
      required: true,
      min: 1,
    },

    maxQuantity: {
      type: Number,
      default: null,
      min: 1,
    },

    price: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: true }
);

// =====================================
// PRODUCT VARIANTS / PACK SIZES
// =====================================

const variantSchema = new mongoose.Schema(
  {
    packQuantity: {
      type: Number,
      min: 0.001,
      max: 1000000,
    },
    packUnit: {
      type: String,
      trim: true,
      uppercase: true,
      maxlength: 40,
    },
    baseQuantity: {
      type: Number,
      min: 0.001,
      max: 1000000000,
    },
    packagingType: {
      type: String,
      trim: true,
      maxlength: 80,
    },
    packagingChargePaise: {
      type: Number,
      default: 0,
      min: 0,
      validate: Number.isSafeInteger,
    },

    name: {
      type: String,
      required: true,
      trim: true,
    },

    sku: {
      type: String,
      trim: true,
      default: "",
    },

    unit: {
      type: String,
      default: "1 kg",
      trim: true,
    },

    purchasePrice: {
      type: Number,
      default: 0,
      min: 0,
    },

    price: {
      type: Number,
      required: true,
      min: 0,
    },

    originalPrice: {
      type: Number,
      default: 0,
      min: 0,
    },

    stock: {
      type: Number,
      default: 0,
      min: 0,
    },

    bulkPriceTiers: {
      type: [bulkPriceTierSchema],
      default: [],
    },

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { _id: true }
);

// =====================================
// MAIN PRODUCT SCHEMA
// =====================================


const preparationOptionSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 80,
  },

  code: {
    type: String,
    required: true,
    trim: true,
    uppercase: true,
    maxlength: 40,
  },

  chargePaise: {
    type: Number,
    default: 0,
    min: 0,
    validate: Number.isSafeInteger,
  },

  chargeBasis: {
    type: String,
    enum: ["PER_PACK", "PER_KG", "PER_PIECE"],
    default: "PER_PACK",
  },

  preparationTimeMinutes: {
    type: Number,
    default: 0,
    min: 0,
    max: 1440,
    validate: Number.isSafeInteger,
  },

  isActive: {
    type: Boolean,
    default: true,
  },
});

const advancedProductSchema = new mongoose.Schema({
  enabled: {
    type: Boolean,
    default: false,
  },

  inventoryMode: {
    type: String,
    enum: ["PACK", "SHARED", "VARIANT"],
    default: "PACK",
  },

  baseStockUnit: {
    type: String,
    enum: ["GRAM", "MILLILITRE", "PIECE"],
    default: "PIECE",
  },

  preparationEnabled: {
    type: Boolean,
    default: false,
  },

  weightBasis: {
    type: String,
    enum: ["BEFORE_PREPARATION", "AFTER_PREPARATION"],
    default: "BEFORE_PREPARATION",
  },

  preparationOptions: {
    type: [preparationOptionSchema],
    default: [],
    validate: {
      validator: options =>
        options.length <= 30 &&
        new Set(options.map(o => o.code)).size === options.length,
      message: "Invalid or duplicate preparation options.",
    },
  },

  bulkEnabled: {
    type: Boolean,
    default: false,
  },

  minimumMarginBps: {
    type: Number,
    default: 0,
    min: 0,
    max: 9999,
    validate: Number.isSafeInteger,
  },
}, { _id: false });

const productSchema = new mongoose.Schema(
  {
    advanced: {
      type: advancedProductSchema,
      default: () => ({}),
    },

    reviewState:{type:String,enum:["PENDING","APPROVED","REJECTED","DISABLED"],index:true},
    requestedBranch:{type:mongoose.Schema.Types.ObjectId,ref:"Branch",immutable:true,index:true},
    reviewedBy:{type:mongoose.Schema.Types.ObjectId,ref:"User"},
    brand:{type:String,trim:true,maxlength:80},
    gstRate:{type:Number,min:0,max:100},
    catalogBranch: { type: mongoose.Schema.Types.ObjectId, ref: "Branch", immutable: true, index: true },
    // BASIC INFORMATION

    name: {
      type: String,
      required: true,
      trim: true,
    },

    description: {
      type: String,
      default: "",
      trim: true,
    },

    // V1483_IMAGE_STORAGE_GUARD
    image: {
      type: String,
      default: "",
      validate: {
        validator: value =>
          typeof value === "string" &&
          !/^data:/i.test(value.trim()),
        message: "Upload product photos to cloud storage first.",
      },
    },

    images: {
      type: [String],
      default: undefined,
      validate: {
        validator: value =>
          Array.isArray(value) &&
          value.length <= 4 &&
          value.every(image =>
            typeof image === "string" &&
            !/^data:/i.test(image.trim())
          ),
        message: "Use up to four stored image URLs, not Base64 images.",
      },
    },

    sku:{type:String,trim:true,uppercase:true,maxlength:80},
    barcode:{type:String,trim:true,maxlength:80},
    hsn:{type:String,trim:true,maxlength:12},
    supplierName: { type: String, trim: true, default: "", maxlength: 150 },
    licenceType: { type: String, trim: true, default: "", maxlength: 80 },
    licenceNumber: { type: String, trim: true, default: "", maxlength: 100 },

    // CATEGORY SYSTEM

    packTemplates: {type:[{_id:false,style:{type:String,required:true},grams:{type:Number,required:true}}],default:[]},
    imageLibraryId: {type:mongoose.Schema.Types.ObjectId,ref:"ProductImageLibrary",index:true,default:null},
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Category",
      default: null,
    },

    subCategoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Category",
      default: null,
    },

    // Old category field for compatibility

    category: {
      type: String,
      required: true,
      trim: true,
    },

    // PRODUCT TYPE

    foodType: { type: String, enum: ["", "VEG", "NON_VEG"], default: "" },

    productType: {
      type: String,
      enum: ["retail", "wholesale", "both"],
      default: "retail",
    },

    // PRODUCT PRICING

    pricingMode: {
      type: String,
      enum: ["single", "tiered", "variants"],
      default: "single",
    },

    purchasePrice: {
      type: Number,
      default: 0,
      min: 0,
    },

    price: {
      type: Number,
      required: true,
      min: 0,
    },

    originalPrice: {
      type: Number,
      default: 0,
      min: 0,
    },

    unit: {
      type: String,
      default: "1 kg",
      trim: true,
    },

    minOrderQuantity: {
      type: Number,
      default: 1,
      min: 1,
    },

    bulkPriceTiers: {
      type: [bulkPriceTierSchema],
      default: [],
    },

    // PACK SIZE VARIANTS

    variants: {
      type: [variantSchema],
      default: [],
    },

    // INVENTORY

    stock: {
      type: Number,
      default: 0,
      min: 0,
    },

    // SELLER INFORMATION

    sellerType: {
      type: String,
      enum: ["ORGANIGO", "PARTNER"],
      default: "ORGANIGO",
    },

    sellerId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },

    // PRODUCT FLAGS

    isSpecial: {
      type: Boolean,
      default: false,
    },

    isDemanding: {
      type: Boolean,
      default: false,
    },

    isOnOffer: {
      type: Boolean,
      default: false,
    },

    // PRODUCT STATUS

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

// =====================================
// EXPORT MODEL
// =====================================

for(const field of ["sku","barcode"]) {
  productSchema.index({[field]:1},{unique:true,partialFilterExpression:{[field]:{$type:"string",$gt:""}}});
}
const {expose}=require("../utils/businessId");
expose(productSchema,"product");
expose(variantSchema,"variant");
module.exports = mongoose.model("Product", productSchema);