const mongoose = require("mongoose");

const sectionSchema = new mongoose.Schema({
  mobileImage: {type:String, maxlength:2048},
  mobilePosition: {type:String,enum:["center","top","bottom","left","right"]},
  partnerTarget:{type:String,enum:["/about/partner","/about/careers","/about/contact",""]},
  ctaLabel: { type: String, trim:true, maxlength:40 },
  slot: { type: String, trim: true, maxlength: 40 },
  enabled: { type: Boolean, default: true },
  // V147_ADVANCED_MEDIA

  layout: {
    type: String,
    enum: ["full", "left", "right"],
    default: "full"
  },

  aspectRatio: {
    type: String,
    enum: ["16:9", "4:3", "1:1", "original"],
    default: "16:9"
  },

  imageFit: {
    type: String,
    enum: ["contain", "cover"],
    default: "contain"
  },

  poster: {
    type: String,
    trim: true,
    default: "",
    maxlength: 2048
  },

  caption: {
    type: String,
    trim: true,
    default: "",
    maxlength: 300
  },

  altText: {
    type: String,
    trim: true,
    default: "",
    maxlength: 200
  },

  heading: {
    type: String,
    required: true,
    trim: true,
    maxlength: 160
  },
  text: {
    type: String,
    required: true,
    trim: true,
    maxlength: 12000
  },
  image: {
    type: String,
    default: "",
    maxlength: 2048
  },
  video: {
    type: String,
    default: "",
    maxlength: 2048
  }
}, { _id: false });

const contentSchema = new mongoose.Schema({
  // Validated by the existing draft/publish/restore boundary; no arbitrary CSS or JS.
  landingSettings: {type:mongoose.Schema.Types.Mixed, validate:{validator:value=>{try{require("../utils/landingSettings").validateLandingSettings(value);return true;}catch{return false;}}}},
  title: {
    type: String,
    required: true,
    trim: true,
    maxlength: 160
  },
  sections: {
    type: [sectionSchema],
    default: [],
    validate: {
      validator: value => value.length <= 40,
      message: "Maximum 40 sections allowed."
    }
  }
}, { _id: false });

const schema = new mongoose.Schema({
  slug: {
    type: String,
    required: true,
    immutable: true,
    unique: true,
    enum: [
      "overview", "fresh", "kitchen", "mart",
      "careers", "partner", "terms", "privacy",
      "refund", "help", "faqs", "order-support",
      "delivery", "open-source", "licenses",
      "contact", "footer", "landing"
    ]
  },
  draft: {
    type: contentSchema,
    required: true
  },
  published: {
    type: contentSchema,
    default: null
  },
  version: {
    type: Number,
    default: 0,
    min: 0
  },
  publishedAt: {
    type: Date,
    default: null
  },
  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  }
}, {
  timestamps: true,
  optimisticConcurrency: true,
  strict: "throw"
});

module.exports = mongoose.model(
  "WebsiteContent", schema
);
