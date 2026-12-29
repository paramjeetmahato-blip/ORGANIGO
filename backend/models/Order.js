const mongoose = require("mongoose");

// =====================================
// ORDER ITEM SCHEMA
// =====================================

const orderItemSchema = new mongoose.Schema({
  sku:String, hsn:String, rawProductId:mongoose.Schema.Types.ObjectId, rawGrams:Number, netGrams:Number, cuttingPaise:Number, minutes:Number,
  originalPrice: Number,
  productId: {
    type: String,
    default: "",
  },
  name: {
    type: String,
    required: true,
  },
  image: {
    type: String,
    default: "",
  },
  price: {
    type: Number,
    required: true,
  },
  quantity: {
    type: Number,
    required: true,
  },
  unit: {
    type: String,
    default: "",
  },
});

// =====================================
// CUSTOMER SCHEMA
// =====================================

const customerSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
  },
  phone: {
    type: String,
    required: true,
  },
  address: {
    type: String,
    required: true,
  },
  city: String,
  state: String,
  pincode: String,
});

// =====================================
// LOCATION SCHEMA
// =====================================

const locationSchema = new mongoose.Schema({
  name: String,
  fullAddress: String,
  latitude: Number,
  longitude: Number,
});

// =====================================
// RIDER LOCATION SCHEMA
// =====================================

const riderLocationSchema = new mongoose.Schema(
  {
    latitude: {
      type: Number,
      default: null,
    },
    longitude: {
      type: Number,
      default: null,
    },
    updatedAt: {
      type: Date,
      default: null,
    },
  },
  { _id: false }
);

// =====================================
// ORDER STATUS HISTORY
// =====================================

const statusHistorySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      required: true,
    },
    message: {
      type: String,
      default: "",
    },
    updatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

// =====================================
// MAIN ORDER SCHEMA
// =====================================

const orderSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },

    // CUSTOMER SELECTED SAVED ADDRESS ID
    selectedAddressId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },

    // V146_ORDER_IDEMPOTENCY
    checkoutRequestId: {
      type: String,
      immutable: true,
      select: false,
      maxlength: 36
    },

    checkoutRequestHash: {
      type: String,
      immutable: true,
      select: false,
      maxlength: 64
    },

    checkoutGroup: {type:String,index:true},
    deliveryIndex: Number,
    deliveryCount: Number,
    orderId: {
      type: String,
      required: true,
      unique: true,
    },

    customer: {
      type: customerSchema,
      required: true,
    },

    location: locationSchema,

    items: {
      type: [orderItemSchema],
      required: true,
    },

    store: {code:String,name:String,address:String,branchId:mongoose.Schema.Types.ObjectId,organizationId:mongoose.Schema.Types.ObjectId},
    charges: mongoose.Schema.Types.Mixed,
    invoiceId: {type:String,unique:true,sparse:true},
    total: {
      type: Number,
      required: true,
    },

    refundId: {type:String,unique:true,sparse:true},
    refundKey: {type:String,select:false},
    refundBy: {type:mongoose.Schema.Types.ObjectId,ref:"User",select:false},
    refundStatus:String,
    refundedAt:Date,
    paymentReference: String,
    paidAt: Date,
    collectedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", select: false },
    checkoutKey: { type: String, select: false },
    paymentExpiresAt: Date,
    paymentStartedAt: Date,

    paymentMethod: {
      type: String,
      default: "Cash on Delivery",
    },

    paymentStatus: {
      type: String,
      default: "Pending",
    },

    status: {
      type: String,
      default: "Order Placed",
    },

    // RIDER ASSIGNMENT
    riderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },

    riderName: {
      type: String,
      default: "",
    },

    riderPhone: {
      type: String,
      default: "",
    },

    riderAssignedAt: {
      type: Date,
      default: null,
    },

    // RIDER ASSIGNMENT WORKFLOW

    riderAssignmentStatus: {
      type: String,
      enum: [
        "UNASSIGNED",
        "ASSIGNED",
        "ACCEPTED",
        "REJECTED",
        "PICKED_UP",
        "COMPLETED",
        "FAILED",
        "REVOKED"
      ],
      default: undefined,
    },

    riderAcceptedAt: {
      type: Date,
      default: null,
    },

    riderRejectedAt: {
      type: Date,
      default: null,
    },

    riderRejectionReason: {
      type: String,
      trim: true,
      maxlength: 300,
      default: "",
    },

    riderPickedUpAt: {
      type: Date,
      default: null,
    },

    riderCompletedAt: {
      type: Date,
      default: null,
    },

    riderAssignmentHistory: {
      type: [
        {
          riderId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
          },

          status: {
            type: String,
            enum: [
              "ASSIGNED",
              "ACCEPTED",
              "REJECTED",
              "PICKED_UP",
              "COMPLETED",
              "FAILED",
              "REVOKED"
            ],
            required: true,
          },

          actorId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null,
          },

          reason: {
            type: String,
            trim: true,
            maxlength: 300,
            default: "",
          },

          updatedAt: {
            type: Date,
            default: Date.now,
          },
        }
      ],
      default: [],
    },

    // RIDER LIVE LOCATION
    riderLocation: {
      type: riderLocationSchema,
      default: () => ({}),
    },

    statusHistory: {
      type: [statusHistorySchema],
      default: function () {
        return [
          {
            status: "Order Placed",
            message: "Your order has been placed successfully.",
            updatedAt: new Date(),
          },
        ];
      },
    },

    cancelledAt: {
      type: Date,
      default: null,
    },

    cancellationReason: {
      type: String,
      default: "",
    },

    mapLink: String,

    deliveryDistance: Number,

    orderDate: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

// One delivery per customer checkout request and index
orderSchema.index(
  {
    userId: 1,
    checkoutRequestId: 1,
    deliveryIndex: 1
  },
  {
    unique: true,
    name: "unique_customer_checkout_delivery",
    partialFilterExpression: {
      checkoutRequestId: {$type:"string"}
    }
  }
);

orderSchema.index({updatedAt:1},{name:"push_committed_updates"});
orderSchema.index({orderDate:1},{name:"company_order_date"});
orderSchema.index({"store.branchId":1,orderDate:1},{name:"company_branch_order_date"});
orderSchema.set("optimisticConcurrency",true);
const {expose}=require("../utils/businessId");
expose(orderSchema,"order");
// V146_SCALABLE_QUERY_INDEX
orderSchema.index(
  {"userId":1,"createdAt":-1},
  {name:"customer_order_history"}
);

module.exports = mongoose.model("Order", orderSchema);