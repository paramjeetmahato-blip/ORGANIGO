const mongoose = require("mongoose");

// =====================================
// PURCHASE ITEM SCHEMA
// =====================================

const purchaseItemSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },

    variantId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },

    productName: {
      type: String,
      required: true,
      trim: true,
    },

    quantity: {
      type: Number,
      required: true,
      min: 0.000001,
    },

    unit: {
      type: String,
      required: true,
      trim: true,
    },

    baseQuantity: {
      type: Number,
      required: true,
      min: 0.000001,
    },

    baseUnit: {
      type: String,
      enum: ["GRAM", "MILLILITRE", "PIECE"],
      required: true,
    },

    // Exact accounting-only draft values; legacy fields remain unchanged.
    inventoryId: { type: mongoose.Schema.Types.ObjectId, ref: "Inventory", immutable: true },
    draftAmountPaise: { type: Number, min: 1, validate: Number.isSafeInteger, immutable: true },

    purchaseRate: {
      type: Number,
      required: true,
      min: 0,
    },

    totalAmount: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  {
    _id: true,
  }
);

// =====================================
// PURCHASE SCHEMA
// =====================================

const purchaseSchema = new mongoose.Schema(
  {
    // Organization Reference
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
    },

    // Branch Reference
    branchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Branch",
      required: true,
    },

    // Supplier Reference
    supplierId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Supplier",
      required: true,
    },

    // Draft estimate only: no stock or journal effect.
    draftFingerprint: { type: String, select: false, immutable: true, match: /^[a-f0-9]{64}$/ },
    draftTotalPaise: { type: Number, min: 1, validate: Number.isSafeInteger, immutable: true },

    // Purchase Information
    purchaseNumber: {
      type: String,
      required: true,
      trim: true,
    },

    invoiceNumber: {
      type: String,
      trim: true,
      default: "",
    },

    purchaseDate: {
      type: Date,
      default: Date.now,
    },

    items: {
      type: [purchaseItemSchema],
      validate: {
        validator: function (items) {
          return items.length > 0;
        },
        message: "Purchase must contain at least one item.",
      },
    },

    // Financial Information
    subtotal: {
      type: Number,
      required: true,
      min: 0,
    },

    discount: {
      type: Number,
      default: 0,
      min: 0,
    },

    taxAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    transportCharge: {
      type: Number,
      default: 0,
      min: 0,
    },

    otherCharges: {
      type: Number,
      default: 0,
      min: 0,
    },

    totalAmount: {
      type: Number,
      required: true,
      min: 0,
    },

    // Payment Information
    paidAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    dueAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    paymentMethod: {
      type: String,
      enum: [
        "CASH",
        "UPI",
        "BANK_TRANSFER",
        "CARD",
        "CREDIT",
        "OTHER",
      ],
      default: "CASH",
    },

    paymentStatus: {
      type: String,
      enum: [
        "UNPAID",
        "PARTIAL",
        "PAID",
      ],
      default: "UNPAID",
    },

    // Purchase Status
    status: {
      type: String,
      enum: [
        "DRAFT",
        "RECEIVED",
        "CANCELLED",
      ],
      default: "DRAFT",
    },

    // Additional Information
    notes: {
      type: String,
      trim: true,
      default: "",
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// New controlled drafts are exact-paise estimates only. Legacy purchases are
// not subject to this additional validation. Receipt/posting must extend this
// guard through a dedicated workflow, never by changing status directly.
purchaseSchema.pre("validate",function(){
  if(this.draftFingerprint===undefined && this.draftTotalPaise===undefined)return;
  const items=this.items||[];
  const ids=items.map(item=>String(item.inventoryId||""));
  const total=items.reduce((sum,item)=>sum+(Number.isSafeInteger(item.draftAmountPaise)?item.draftAmountPaise:0),0);
  if(!this.draftFingerprint||!Number.isSafeInteger(this.draftTotalPaise)||this.draftTotalPaise<=0||
    !items.length||items.length>50||ids.some(value=>!value)||new Set(ids).size!==ids.length||
    items.some(item=>!Number.isSafeInteger(item.draftAmountPaise)||item.draftAmountPaise<=0||
      !Number.isSafeInteger(item.baseQuantity)||item.baseQuantity<=0||item.quantity!==item.baseQuantity||item.unit!==item.baseUnit||item.totalAmount!==item.draftAmountPaise/100)||
    total!==this.draftTotalPaise||this.subtotal!==total/100||this.totalAmount!==total/100||
    this.status!=="DRAFT"||this.paidAmount!==0||this.dueAmount!==0||this.taxAmount!==0||
    this.discount!==0||this.transportCharge!==0||this.otherCharges!==0)
    this.invalidate("draftTotalPaise","Controlled purchase draft must be balanced and unposted.");
});

// =====================================
// INDEXES
// =====================================

purchaseSchema.index(
  {
    organizationId: 1,
    purchaseNumber: 1,
  },
  {
    unique: true,
  }
);

purchaseSchema.index({
  organizationId: 1,
  branchId: 1,
  purchaseDate: -1,
});

purchaseSchema.index({
  organizationId: 1,
  supplierId: 1,
});

// =====================================
// EXPORT MODEL
// =====================================

module.exports =
  mongoose.models.Purchase ||
  mongoose.model("Purchase", purchaseSchema);
