
const mongoose=require("mongoose");

const checkoutRequestSchema=new mongoose.Schema(
  {
    userId:{
      type:mongoose.Schema.Types.ObjectId,
      ref:"User",
      required:true,
      immutable:true
    },

    requestId:{
      type:String,
      required:true,
      immutable:true,
      match:/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
    },

    requestHash:{
      type:String,
      immutable:true,
      select:false,
      match:/^[0-9a-f]{64}$/
    },

    status:{
      type:String,
      enum:[
        "PENDING",
        "COMPLETED",
        "REJECTED",
        "CANCELLED"
      ],
      default:"PENDING",
      required:true
    },

    checkoutGroup:{
      type:String,
      maxlength:80
    },

    completedAt:Date,

    closedAt:Date,

    resolutionCode:{
      type:String,
      maxlength:80
    }
  },
  {
    timestamps:true,
    optimisticConcurrency:true
  }
);

// V146_CHECKOUT_REQUEST_REGISTRY

checkoutRequestSchema.index(
  {
    userId:1,
    requestId:1
  },
  {
    unique:true,
    name:"unique_customer_checkout_request"
  }
);

checkoutRequestSchema.index(
  {
    userId:1,
    status:1,
    updatedAt:-1
  },
  {
    name:"customer_checkout_status_lookup"
  }
);

module.exports=mongoose.model(
  "CheckoutRequest",
  checkoutRequestSchema
);
