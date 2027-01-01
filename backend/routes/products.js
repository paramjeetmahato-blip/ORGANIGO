// V1483_MANDATORY_CDN
const express = require("express");
const mongoose = require("mongoose");

const router = express.Router();

const Product = require("../models/Product");
const Category = require("../models/Category");
const { buildProductImages } = require("../utils/productImages");
const {
  uploadProductImages
} = require("../utils/cloudProductImages");

const { protect, authorize } = require("../middleware/auth");

// =====================================================
// COMMON HELPERS
// =====================================================

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);


const sendError = (res, error, fallbackMessage) => {
  console.error("PRODUCT API ERROR:", {
    name: error.name,
    code: error.code,
    status: error.status || error.statusCode,
  });

  if (error.code === 11000) {
    return res.status(409).json({
      success: false,
      message: "Duplicate product information.",
    });
  }

  if (error.status === 403 || error.statusCode === 403) {
    return res.status(403).json({
      success: false,
      message: "Access denied.",
    });
  }

  if (error.statusCode === 400) {
    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }

  if (["ValidationError", "CastError"].includes(error.name)) {
    return res.status(400).json({
      success: false,
      message: "Invalid product information.",
    });
  }

  return res.status(500).json({
    success: false,
    message: fallbackMessage,
  });
};

const throwValidationError = (message) => {
const error = new Error(message);
error.statusCode = 400;
throw error;
};

// =====================================================
// CATEGORY VALIDATION
// =====================================================

const validateProductCategory = async (data) => {
let categoryId = data.categoryId || null;
let subCategoryId = data.subCategoryId || null;

let categoryName = data.category || "";

if (categoryId && !isValidId(categoryId)) {
throwValidationError("Invalid category ID.");
}

if (subCategoryId && !isValidId(subCategoryId)) {
throwValidationError("Invalid subcategory ID.");
}

let mainCategory = null;

if (categoryId) {
mainCategory = await Category.findOne({
_id: categoryId,
isActive: true,
parentCategory: null,
});

if (!mainCategory) {
  throwValidationError("Active main category not found.");
}

}

if (subCategoryId) {
const subCategory = await Category.findOne({
_id: subCategoryId,
isActive: true,
});

if (!subCategory || !subCategory.parentCategory) {
  throwValidationError("Active subcategory not found.");
}

if (
  categoryId &&
  subCategory.parentCategory.toString() !== categoryId.toString()
) {
  throwValidationError(
    "Selected subcategory does not belong to this main category."
  );
}

if (!categoryId) {
  categoryId = subCategory.parentCategory;

  mainCategory = await Category.findOne({
    _id: categoryId,
    isActive: true,
    parentCategory: null,
  });

  if (!mainCategory) {
    throwValidationError("Parent category not found.");
  }
}

}

if (mainCategory) {
categoryName = mainCategory.name;
}

if (!categoryName || !String(categoryName).trim()) {
throwValidationError("Product category is required.");
}

return {
categoryId,
subCategoryId,
category: String(categoryName).trim(),
};
};

// =====================================================
// BULK PRICE VALIDATION
// =====================================================

const validateTiers = (tiers = []) => {
if (!Array.isArray(tiers)) {
throwValidationError("Bulk pricing must be an array.");
}

const sortedTiers = [...tiers].sort(
(a, b) => Number(a.minQuantity) - Number(b.minQuantity)
);

for (let index = 0; index < sortedTiers.length; index++) {
const tier = sortedTiers[index];

const min = Number(tier.minQuantity);

const max =
  tier.maxQuantity === null ||
  tier.maxQuantity === undefined ||
  tier.maxQuantity === ""
    ? null
    : Number(tier.maxQuantity);

const price = Number(tier.price);

if (
  !Number.isInteger(min) ||
  min < 1 ||
  !Number.isFinite(price) ||
  price < 0
) {
  throwValidationError("Invalid bulk pricing information.");
}

if (max !== null && (!Number.isInteger(max) || max < min)) {
  throwValidationError("Invalid bulk pricing quantity range.");
}

if (index > 0) {
  const previous = sortedTiers[index - 1];

  const previousMax =
    previous.maxQuantity === null ||
    previous.maxQuantity === undefined ||
    previous.maxQuantity === ""
      ? Infinity
      : Number(previous.maxQuantity);

  if (min <= previousMax) {
    throwValidationError("Bulk pricing ranges cannot overlap.");
  }
}

}

return sortedTiers.map((tier) => ({
minQuantity: Number(tier.minQuantity),
maxQuantity:
tier.maxQuantity === null ||
tier.maxQuantity === undefined ||
tier.maxQuantity === ""
? null
: Number(tier.maxQuantity),
price: Number(tier.price),
}));
};

// =====================================================
// VARIANT VALIDATION
// =====================================================

const validateVariants = (variants = []) => {
if (!Array.isArray(variants)) {
throwValidationError("Product variants must be an array.");
}

return variants.map((variant) => {
if (!variant.name || !String(variant.name).trim()) {
throwValidationError("Every variant needs a name.");
}

const price = Number(variant.price);
const purchasePrice = Number(variant.purchasePrice || 0);
const originalPrice = Number(variant.originalPrice || 0);
const stock = Number(variant.stock || 0);

if (!Number.isFinite(price) || price < 0) {
  throwValidationError("Invalid variant selling price.");
}

if (
  !Number.isFinite(purchasePrice) ||
  purchasePrice < 0 ||
  !Number.isFinite(originalPrice) ||
  originalPrice < 0 ||
  !Number.isFinite(stock) ||
  stock < 0
) {
  throwValidationError("Invalid variant price or stock.");
}

return {
  name: String(variant.name).trim(),
  sku: String(variant.sku || "").trim(),
  unit: String(variant.unit || "1 kg").trim(),
  purchasePrice,
  price,
  originalPrice,
  stock,
  bulkPriceTiers: validateTiers(
    variant.bulkPriceTiers || []
  ),
  isActive: variant.isActive !== false,
};

});
};

// =====================================================
// BUILD & VALIDATE PRODUCT DATA
// =====================================================

const buildProductData = async (body, existingProduct = null) => {
const data = {};

const allowedFields = [
"name",
"description",
"sku","barcode","hsn",
"supplierName",
"licenceType",
"licenceNumber",
"foodType",
"productType",
"pricingMode",
"purchasePrice",
"price",
"originalPrice",
"unit",
"minOrderQuantity",
"bulkPriceTiers",
"variants",
"stock",
"isSpecial",
"isDemanding",
"isOnOffer",
"isActive",
];

allowedFields.forEach((field) => {
if (body[field] !== undefined) {
data[field] = body[field];
}
});

if (body.imageLibraryId) {
  if(typeof body.imageLibraryId!=="string" || !isValidId(body.imageLibraryId)) throwValidationError("Invalid photo reference.");
  const library=await require("../models/ProductImageLibrary").findOne({_id:body.imageLibraryId,isActive:true,mediaType:{$in:["Product",null]}}).select("images").lean();
  if(!library?.images?.length) throwValidationError("Select an active library photo.");
  data.imageLibraryId=library._id;
  data.images=library.images;
  data.image=library.images[0];
} else {
  Object.assign(data, buildProductImages(body, existingProduct));
  if(body.imageLibraryId===null || body.image!==undefined || body.images!==undefined)data.imageLibraryId=null;
}
if(!existingProduct && !String(data.sku || "").trim()) {
  data.sku="ORG-"+new mongoose.Types.ObjectId().toString().toUpperCase();
}

// BASIC INFORMATION

const name = data.name ?? existingProduct?.name;

if (!name || !String(name).trim()) {
throwValidationError("Product name is required.");
}

if (data.name !== undefined) {
data.name = String(data.name).trim();
}

// CATEGORY INFORMATION

const categoryChanged =
body.categoryId !== undefined ||
body.subCategoryId !== undefined ||
body.category !== undefined;

if (categoryChanged || !existingProduct) {
const categoryData = await validateProductCategory({
categoryId:
body.categoryId ??
existingProduct?.categoryId?.toString() ??
null,

  subCategoryId:
    body.subCategoryId !== undefined
      ? body.subCategoryId
      : existingProduct?.subCategoryId?.toString() || null,

  category:
    body.category ??
    existingProduct?.category ??
    "",
});

Object.assign(data, categoryData);

}

if (data.foodType !== undefined && !["", "VEG", "NON_VEG"].includes(data.foodType)) {
  throwValidationError("Invalid food classification.");
}

// PRODUCT TYPE

const productType =
data.productType ?? existingProduct?.productType ?? "retail";

if (!["retail", "wholesale", "both"].includes(productType)) {
throwValidationError("Invalid product type.");
}

data.productType = productType;

// PRICING MODE

const pricingMode =
data.pricingMode ?? existingProduct?.pricingMode ?? "single";

if (!["single", "tiered", "variants"].includes(pricingMode)) {
throwValidationError("Invalid pricing mode.");
}

data.pricingMode = pricingMode;

// PURCHASE PRICE

const purchasePrice = Number(
data.purchasePrice ?? existingProduct?.purchasePrice ?? 0
);

if (!Number.isFinite(purchasePrice) || purchasePrice < 0) {
throwValidationError("Invalid purchase price.");
}

data.purchasePrice = purchasePrice;

// ORIGINAL PRICE

const originalPrice = Number(
data.originalPrice ?? existingProduct?.originalPrice ?? 0
);

if (!Number.isFinite(originalPrice) || originalPrice < 0) {
throwValidationError("Invalid original price.");
}

data.originalPrice = originalPrice;

// STOCK

const stock = Number(data.stock ?? existingProduct?.stock ?? 0);

if (!Number.isFinite(stock) || stock < 0) {
throwValidationError("Invalid product stock.");
}

data.stock = stock;

// MINIMUM ORDER QUANTITY

const minOrderQuantity = Number(
data.minOrderQuantity ??
existingProduct?.minOrderQuantity ??
1
);

if (
!Number.isInteger(minOrderQuantity) ||
minOrderQuantity < 1
) {
throwValidationError("Minimum order quantity must be at least 1.");
}

data.minOrderQuantity = minOrderQuantity;

// BULK PRICE TIERS

const tiers = validateTiers(
data.bulkPriceTiers ??
existingProduct?.bulkPriceTiers ??
[]
);

data.bulkPriceTiers = tiers;

// PRODUCT VARIANTS

const variants = validateVariants(
data.variants ?? existingProduct?.variants ?? []
);

data.variants = variants;

// SELLING PRICE

let finalPrice = data.price ?? existingProduct?.price;

if (pricingMode === "variants") {
if (variants.length === 0) {
throwValidationError("Please add at least one product variant.");
}

finalPrice = Math.min(
  ...variants.map((variant) => variant.price)
);

}

if (
finalPrice === undefined ||
finalPrice === null ||
finalPrice === "" ||
!Number.isFinite(Number(finalPrice)) ||
Number(finalPrice) < 0
) {
throwValidationError("Valid selling price is required.");
}

data.price = Number(finalPrice);

// PRODUCT UNIT

if (data.unit !== undefined) {
data.unit = String(data.unit).trim();
}

// DESCRIPTION

if (data.description !== undefined) {
data.description = String(data.description).trim();
}

for (const field of ["sku","barcode","hsn","supplierName", "licenceType", "licenceNumber"]) {
  if (data[field] !== undefined) data[field] = String(data[field] ?? "").trim();
}

// SELLER INFORMATION

// Currently all products belong to ORGANIGO.
// Partner seller support will be added later
// with proper seller authentication.

data.sellerType = "ORGANIGO";
data.sellerId = null;

return data;
};

// =====================================================
// GET ACTIVE PRODUCTS - CUSTOMER
// =====================================================

// ORGANIGO_PUBLIC_PARTNERS_V12_1
// V146_PUBLIC_CATALOG_OPTIMIZATION

const {
  categoryMetadataCache,

}=require("../utils/catalogCache");

// V146_BROWSING_LIMITS
const {
  productBrowseLimiter,
  partnerBrowseLimiter
}=require("../middleware/apiRateLimits");

function catalogMetadata(){return categoryMetadataCache.get(
  "catalog-category-metadata",
  async()=>{
    const [disabled,departments]=await Promise.all([
      Category.find({isActive:false})
        .select("_id").lean(),
      Category.find({
        isActive:true,parentCategory:null
      }).select("_id department").lean()
    ]);

    return {disabled,departments};
  }
);}
router.get("/partners", partnerBrowseLimiter, async (req,res)=>{
  res.set("Cache-Control","private, no-store");
  try {
    const commerce=require("../config/commerce");
    const market=require("../config/marketplace");
    const {businessId}=require("../utils/businessId");
    const shop=await commerce.store();
    const settings=await commerce.delivery(shop);
    let point=market.locationFromHeaders(req);
    const hasHeaders=req.get("X-Delivery-Lat")!==undefined || req.get("X-Delivery-Lng")!==undefined;
    if(hasHeaders && !point) return res.status(400).json({success:false,message:"Invalid delivery location."});
    const preview=!point && req.query.browse==="chaibasa";
    if(preview) point={latitude:settings.hubLatitude,longitude:settings.hubLongitude};
    if(!point || !settings.isDeliveryActive) return res.json({success:true,count:0,stores:[],preview});
    const published=await market.published();
    const branches=published.filter(b=>b.branchType==="PARTNER" && String(b._id)!==String(shop.branch?._id));
    const nearby=market.nearbyStores(branches,point);
    const orgs=await require("../models/Organization").find({_id:{$in:nearby.map(b=>b.organizationId)},approvalStatus:"APPROVED",isActive:true,onlineStoreEnabled:true}).select("businessType").lean();
    const types=new Map(
      orgs.map(o=>[String(o._id),o.businessType])
    );
    const stores=nearby.filter(b=>types.has(String(b.organizationId))).map(b=>({
      storeId:businessId("store",b._id),name:b.branchName,businessType:b.vendorCategory||types.get(String(b.organizationId)),city:b.address?.city||"",isPartner:true
    }));
    if(req.query.discovery==="1" && !preview){
      const own=market.nearbyStores(published.filter(b=>b.branchType==="OWN" && String(b._id)!==String(shop.branch?._id)),point);
      if(shop.branch?.branchType==="OWN" && market.nearbyStores([shop.branch],point).length) own.push(shop.branch);
      const profiles=own.length ? await require("../models/KitchenProfile").find({
        $or:own.map(b=>({branchId:b._id,organizationId:b.organizationId})),
        isActive:true,acceptingOrders:true,acceptsOneTimeOrders:true
      }).select("branchId services").lean() : [];
      const kitchens=profiles.map(k=>({storeId:businessId("store",k.branchId),services:k.services}));
      if(stores.length){
        const metadata=await catalogMetadata();
        const blocked=metadata.disabled.map(c=>c._id);
        const products=await Product.find({isActive:true,categoryId:{$nin:blocked},subCategoryId:{$nin:blocked}})
          .select("category categoryId catalogBranch image rawProductId optionId").lean();
        const listings=await market.discoverPartners(products,shop,point);
        const departments=new Map(metadata.departments.map(c=>[String(c._id),c.department]));
        const index=new Map(stores.map(store=>[store.storeId,store]));
        for(const store of stores) store.listings=[];
        for(const item of listings){
          index.get(item.storeId)?.listings.push({category:item.category,department:departments.get(String(item.categoryId)),
            image:item.image?.startsWith("https://") ? item.image : ""});
        }
      }
      return res.json({success:true,stores,count:stores.length,kitchens,preview});
    }
    return res.json({success:true,count:stores.length,stores,preview});
  } catch(error) { return sendError(res,error,"Unable to fetch partner stores."); }
});

router.get("/", productBrowseLimiter, async (req, res) => {
try {
const commerce=require("../config/commerce");
const masterQuery = Product.find({
isActive: true,
})
.select("-packTemplates -imageLibraryId -requestedBranch -reviewedBy -reviewState -purchasePrice -variants.purchasePrice -sellerId -supplierName -licenceType -licenceNumber")
.sort({ createdAt: -1 }).lean(); // V1483_LEAN_CATALOG
const market=require("../config/marketplace");
res.set("Cache-Control","private, no-store");
const metadataQuery=catalogMetadata();
// V1483_PARALLEL_CATALOG
const [master,metadata,shop]=await Promise.all([
  masterQuery,
  metadataQuery,
  commerce.store()
]);

const disabled=new Set(
  metadata.disabled.map(c=>String(c._id))
);
const active=master.filter(p=>!disabled.has(String(p.categoryId))&&!disabled.has(String(p.subCategoryId)));

let point = market.locationFromHeaders(req);
// Public preview only. Cart, quotes and orders always use the actual delivery point.
if (!point && req.query.browse === "chaibasa") {
  const settings = await commerce.delivery(shop);
  point = {latitude: settings.hubLatitude, longitude: settings.hubLongitude};
}
const storeId=req.query.storeId;
if (storeId !== undefined &&
    (typeof storeId !== "string" ||
    !/^STR-[A-F0-9]{24}$/.test(storeId))) {
  return res.status(400).json({
    success:false,
    message:"Invalid store ID."
  });
}
const products=await market.catalog(active,shop,point,storeId || null);
const categories=metadata.departments;
const departments=new Map(categories.map(c=>[String(c._id),c.department]));
for(const product of products) {
  const configured=departments.get(String(product.categoryId?._id || product.categoryId));
  product.department=['Fresh','Kitchen','Mart'].includes(configured)?configured:'Auto';
}

res.status(200).json({
  success: true,
  count: products.length,
  products,
});

} catch (error) {
sendError(res, error, "Unable to fetch products.");
}
});

// =====================================================
// GET ACTIVE PRODUCTS - ADMIN
// =====================================================

const {assertStoreAccess}=require("../middleware/storeAccess");
const Inventory=require("../modules/inventory/models/Inventory");
const {recordMovement}=require("../modules/inventory/services/stockMovements");
const Price=require("../models/StorePrice");

async function catalogAccess(req,res,next) {
  try {
    const id=req.get("X-Store-Id");
    req.branch=await assertStoreAccess(req.user,id,"MANAGE_PRODUCTS");
    await assertStoreAccess(req.user,id,"MANAGE_INVENTORY");
    next();
  } catch(error) {
    res.status(error.status || 500).json({message:"Store catalogue unavailable."});
  }
}


const {
  validateVariant,
} = require("../utils/advancedProductValidation");

router.post(
  "/admin/validate-variant",
  protect,
  authorize("admin"),
  catalogAccess,
  async (req, res) => {
    res.set("Cache-Control", "no-store");

    const body = req.body;

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body) ||
      !["GRAM", "MILLILITRE", "PIECE"].includes(body.baseStockUnit)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid product configuration.",
      });
    }

    try {
      const variant = validateVariant(
        body.variant,
        body.baseStockUnit
      );

      return res.status(200).json({
        success: true,
        message: "Product variant validated.",
        variant,
      });
    } catch {
      return res.status(400).json({
        success: false,
        message: "Invalid variant, price or stock configuration.",
      });
    }
  }
);


const {
  validateProductConfiguration,
} = require("../utils/productConfiguration");

router.post(
  "/admin/validate-configuration",
  protect,
  authorize("admin"),
  catalogAccess,
  async (req, res) => {
    res.set("Cache-Control", "no-store");

    try {
      const configuration =
        validateProductConfiguration(req.body);

      return res.status(200).json({
        success: true,
        message: "Product configuration validated.",
        configuration,
      });
    } catch {
      return res.status(400).json({
        success: false,
        message: "Invalid advanced product configuration.",
      });
    }
  }
);

const scope=req=>({branchId:req.branch._id,organizationId:req.branch.organizationId,variantId:null});
async function upload(data) {
  if (
    Array.isArray(data.images) &&
    data.images.length
  ) {
    data.images = await uploadProductImages(data.images);
    data.image = data.images[0] || "";
  }

}
const master=require("./masterCatalog");
master.register(router,{Product,protect,authorize,buildProductData,upload,sendError});

async function saveListing(req,data,id) {
  if (data.pricingMode!=="single" || !Number.isSafeInteger(data.stock) || data.price<=0)
    throwValidationError("Use a single pack with a positive price and whole pack count.");
  if (!id) {
    if(!data.categoryId || !data.unit || data.variants.length || data.bulkPriceTiers.length)
      throwValidationError("Choose a category and one pack size.");
    Object.assign(data,master.metadata(req.body));
    await upload(data);
  }
  return mongoose.connection.transaction(async session=>{
    const product=id
      ? await Product.findOneAndUpdate({_id:id,catalogBranch:req.branch._id,isActive:true},
          {$set:data},{session,returnDocument: "after",runValidators:true})
      : (await Product.create([{...data,requestedBranch:req.branch._id,reviewState:"PENDING",isActive:false,stock:0,purchasePrice:0}],{session}))[0];
    if (!product) throwValidationError("Product unavailable.");
    const filter={...scope(req),productId:product._id};
    const inventory=id ? await Inventory.findOne(filter).session(session)
      : new Inventory({...filter,stockUnit:"PIECE"});
    if (!inventory || (id && (String(inventory.updatedAt.getTime())!==req.get("X-Stock-Version") ||
        String(inventory.quantityOnHand)!==req.get("X-Previous-Stock"))))
      throwValidationError("Stock changed. Refresh the page before editing.");
    const previousStock=inventory.quantityOnHand;
    inventory.set({quantityOnHand:data.stock,isActive:true,updatedBy:req.user.userId,updatedAt:new Date()});
    await inventory.save({session});
    await recordMovement(inventory,previousStock,inventory.quantityOnHand,{kind:"adjustment",actor:req.user.userId},session);
    const rate=(await Price.findOne(filter).session(session)) || new Price(filter);
    rate.set({purchasePaise:Math.round((data.purchasePrice||0)*100),
      sellingPaise:Math.round(data.price*100),mrpPaise:Math.round((data.originalPrice||data.price)*100),
      updatedBy:req.user.userId,isActive:true});
    await rate.save({session});
    return product;
  });
}

router.get(
"/admin/all",
protect,
authorize("admin"), catalogAccess,
async (req, res) => {
try {
const products = await Product.find({
$or:[{catalogBranch:req.branch._id,isActive:true},{requestedBranch:req.branch._id,reviewState:{$in:["PENDING","REJECTED","APPROVED","DISABLED"]}}],
}).sort({ createdAt: -1 });

  const stock=await Inventory.find({...scope(req),productId:{$in:products.map(p=>p._id)}}).lean();
  const byId=new Map(stock.map(row=>[String(row.productId),row]));
  const rates=await Price.find({...scope(req),productId:{$in:products.map(p=>p._id)}}).select("+purchasePaise").lean();
  const prices=new Map(rates.map(row=>[String(row.productId),row]));
  res.status(200).json({
    success: true,
    count: products.length,
    products:products.map(p=>{
      const row=byId.get(String(p._id));
      const rate=prices.get(String(p._id));
      return {...p.toObject(),...(rate?{price:rate.sellingPaise/100,purchasePrice:rate.purchasePaise/100,originalPrice:rate.mrpPaise/100,storeEnabled:rate.isActive && row?.isActive}:{}),stockUnit:row?.stockUnit,stock:row?.quantityOnHand??0,stockVersion:row?.updatedAt?.getTime()};
    }),
  });
} catch (error) {
  sendError(res, error, "Unable to fetch products.");
}

}
);

// =====================================================
// GET DELETED PRODUCTS - ADMIN
// =====================================================

router.get(
"/admin/deleted",
protect,
authorize("admin"), catalogAccess,
async (req, res) => {
try {
const products = await Product.find({
catalogBranch:req.branch._id,
isActive: false,
}).sort({ createdAt: -1 });

  res.status(200).json({
    success: true,
    count: products.length,
    products,
  });
} catch (error) {
  sendError(res, error, "Unable to fetch deleted products.");
}

}
);

// =====================================================
// GET SINGLE PRODUCT - ADMIN
// =====================================================

router.get(
"/admin/:id",
protect,
authorize("admin"), catalogAccess,
async (req, res) => {
try {
if (!isValidId(req.params.id)) {
return res.status(400).json({
success: false,
message: "Invalid product ID.",
});
}

  const product = await Product.findOne({_id:req.params.id,catalogBranch:req.branch._id});

  if (!product) {
    return res.status(404).json({
      success: false,
      message: "Product not found.",
    });
  }

  res.status(200).json({
    success: true,
    product,
  });
} catch (error) {
  sendError(res, error, "Unable to fetch product.");
}

}
);

// =====================================================
// RESTORE PRODUCT - ADMIN
// =====================================================

router.patch(
"/:id/restore",
protect,
authorize("admin"), catalogAccess,
async (req, res) => {
try {
if (!isValidId(req.params.id)) {
return res.status(400).json({
success: false,
message: "Invalid product ID.",
});
}

  const product = await Product.findOneAndUpdate(
    {_id:req.params.id,catalogBranch:req.branch._id},
    { isActive: true },
    { returnDocument: "after", runValidators: true }
  );

  if (!product) {
    return res.status(404).json({
      success: false,
      message: "Product not found.",
    });
  }

  res.status(200).json({
    success: true,
    message: "Product restored successfully.",
    product,
  });
} catch (error) {
  sendError(res, error, "Unable to restore product.");
}

}
);

// =====================================================
// ADD NEW PRODUCT - ADMIN
// =====================================================

router.post(
"/",
protect,
authorize("admin"), catalogAccess,
async (req, res) => {
try {
const productData = await buildProductData(req.body);

  const product = await saveListing(req,productData);

  res.status(201).json({
    success: true,
    message: "Sent to Super Admin for approval. Your stock and price are saved.",
    product,
  });
} catch (error) {
  sendError(res, error, "Unable to add product.");
}

}
);

// =====================================================
// UPDATE PRODUCT - ADMIN
// =====================================================

router.put(
"/:id",
protect,
authorize("admin"), catalogAccess,
async (req, res) => {
try {
if (!isValidId(req.params.id)) {
return res.status(400).json({
success: false,
message: "Invalid product ID.",
});
}

  const existingProduct = await Product.findOne({_id:req.params.id,catalogBranch:req.branch._id});

  if (!existingProduct) {
    return res.status(404).json({
      success: false,
      message: "Product not found.",
    });
  }

  const updateData = await buildProductData(
    {foodType:req.body.foodType,price:req.body.price,purchasePrice:req.body.purchasePrice,originalPrice:req.body.originalPrice,stock:req.body.stock},
    existingProduct
  );

  const product = await saveListing(req,updateData,req.params.id);

  res.status(200).json({
    success: true,
    message: "Product updated successfully.",
    product,
  });
} catch (error) {
  sendError(res, error, "Unable to update product.");
}

}
);

// =====================================================
// SOFT DELETE PRODUCT - ADMIN
// =====================================================

router.delete(
"/:id",
protect,
authorize("admin"), catalogAccess,
async (req, res) => {
try {
if (!isValidId(req.params.id)) {
return res.status(400).json({
success: false,
message: "Invalid product ID.",
});
}

  const product = await Product.findOneAndUpdate(
    {_id:req.params.id,catalogBranch:req.branch._id},
    { isActive: false },
    { returnDocument: "after" }
  );

  if (!product) {
    return res.status(404).json({
      success: false,
      message: "Product not found.",
    });
  }

  res.status(200).json({
    success: true,
    message: "Product moved to Deleted Products successfully.",
  });
} catch (error) {
  sendError(res, error, "Unable to delete product.");
}

}
);

// =====================================================
// EXPORT ROUTER
// =====================================================

module.exports = router;