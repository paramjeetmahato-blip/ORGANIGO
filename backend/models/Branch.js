const mongoose = require("mongoose");
const {
  MANAGEMENT_MODES,
  DEFAULT_MANAGEMENT_MODE
} = require("../config/storeManagement");

// =====================================
// BRANCH SCHEMA
// =====================================

const branchSchema = new mongoose.Schema(
{
// City Reference
cityId: {
  type: mongoose.Schema.Types.ObjectId,
  ref: "City",
  default: null
},

// Organization Reference
organizationId: {
type: mongoose.Schema.Types.ObjectId,
ref: "Organization",
required: true,
},

// Basic Information
branchCode: {
  type: String,
  required: true,
  trim: true,
  uppercase: true,
},

branchName: {
  type: String,
  required: true,
  trim: true,
},

branchType: {
  type: String,
  enum: ["OWN", "FRANCHISE", "PARTNER"],
  default: "OWN",
},

// Contact Information
phone: {
  type: String,
  trim: true,
  default: "",
},

email: {
  type: String,
  trim: true,
  lowercase: true,
  default: "",
},

// Branch Address
address: {
  addressLine: { type: String, default: "" },
  landmark: { type: String, default: "" },
  city: { type: String, default: "" },
  district: { type: String, default: "" },
  state: { type: String, default: "" },
  pincode: { type: String, default: "" },
},

// Geographic Location
location: {
  latitude: {
    type: Number,
    default: null,
    min: -90,
    max: 90,
  },
  longitude: {
    type: Number,
    default: null,
    min: -180,
    max: 180,
  },
},

managementMode: {
  type: String,
  enum: MANAGEMENT_MODES,
  default: DEFAULT_MANAGEMENT_MODE
},

vendorStatus:{type:String,enum:["Draft","Pending Verification","Under Review","Approved","Active","Rejected","Suspended","Inactive"]},
vendorRevision:{type:Number,default:0},
vendorCode:String,
vendorFingerprint:{type:String,select:false},
vendorPrivate:{type:String,select:false},
vendorSchedule:{type:mongoose.Schema.Types.Mixed,select:false},
vendorExpiry:Date,
fixedPaise:{type:Number,select:false,min:0},
franchiseId: {type:mongoose.Schema.Types.ObjectId,ref:"Branch",index:true},
vendorCategory: {type:String,enum:["GENERAL","RESTAURANT","HOTEL","BAKERY","GROCERY","SUPERMARKET","FRUIT_VEGETABLE","DAIRY","CAFE","DHABA","OTHER"]},
commissionBps: {type:Number,min:0,max:10000,validate:Number.isSafeInteger,select:false},
termsRevision: {type:Number,default:0,select:false},
termsBy: {type:mongoose.Schema.Types.ObjectId,select:false},
termsAt: {type:Date,select:false},
marketplaceEnabled: { type: Boolean, default: false },

// Delivery Configuration
deliveryRadiusKm: {
  type: Number,
  default: 10,
  min: 0,
},

// Branch Status
isDefault: {
  type: Boolean,
  default: false,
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

// =====================================
// INDEXES
// =====================================

// Unique branch code inside organization
branchSchema.index(
{ organizationId: 1, branchCode: 1 },
{ unique: true }
);

// Only one default branch per organization
branchSchema.index(
{ organizationId: 1 },
{
// V146_DEFAULT_BRANCH_INDEX_ALIGNMENT
name: "unique_organization_default_branch",
unique: true,
partialFilterExpression: { isDefault: true },
}
);

// Organization branch status
branchSchema.index({
organizationId: 1,
isActive: 1,
});

// =====================================
// EXPORT MODEL
// =====================================

for(const key of ["vendorCode","vendorFingerprint"])branchSchema.index({[key]:1},{unique:true,sparse:true});
branchSchema.index({branchType:1,vendorStatus:1,branchName:1});
const {expose}=require("../utils/businessId");
expose(branchSchema,"store");
// V146_SCALABLE_QUERY_INDEX
branchSchema.index(
  {"isActive":1,"marketplaceEnabled":1},
  {name:"marketplace_active_branches"}
);

branchSchema.index({
  cityId: 1,
  branchType: 1,
  isActive: 1
});

module.exports =
mongoose.models.Branch ||
mongoose.model("Branch", branchSchema);
