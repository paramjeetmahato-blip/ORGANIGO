const mongoose = require("mongoose");

const categorySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },

    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },

    description: {
      type: String,
      default: "",
      trim: true,
    },

    image: {
      type: String,
      default: "",
    },

    // Main Category ya Subcategory
    parentCategory: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Category",
      default: null,
    },

    department: {type:String, enum:["Auto","Fresh","Kitchen","Mart"],default:"Auto"},
    homepage: {type:String, enum:["Both","Desktop","Mobile","Hidden"],default:"Both"},
    sortOrder: {
      type: Number,
      default: 0,
    },

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

const {expose}=require("../utils/businessId");
expose(categorySchema,"category");
module.exports = mongoose.model("Category", categorySchema);