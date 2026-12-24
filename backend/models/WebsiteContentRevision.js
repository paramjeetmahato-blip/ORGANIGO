const mongoose = require("mongoose");

const schema = new mongoose.Schema({

  slug: {
    type: String,
    required: true,
    immutable: true,
    maxlength: 80
  },

  version: {
    type: Number,
    required: true,
    immutable: true,
    min: 1,
    validate: Number.isSafeInteger
  },

  content: {
    type: mongoose.Schema.Types.Mixed,
    required: true,
    immutable: true
  },

  publishedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
    immutable: true
  },

  publishedAt: {
    type: Date,
    required: true,
    immutable: true
  }

}, {
  timestamps: {
    createdAt: true,
    updatedAt: false
  },
  strict: "throw"
});

schema.index(
  { slug: 1, version: -1 },
  {
    unique: true,
    name: "unique_website_content_revision"
  }
);

module.exports = mongoose.model(
  "WebsiteContentRevision",
  schema
);
