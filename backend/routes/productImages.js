// V1483_MANDATORY_CDN
const express = require("express");
const mongoose = require("mongoose");

const Library = require("../models/ProductImageLibrary");
const Category = require("../models/Category");

const { protect, authorize } = require("../middleware/auth");
const { assertStoreAccess } = require("../middleware/storeAccess");
const { buildProductImages } = require("../utils/productImages");
const {
  uploadProductImages
} = require("../utils/cloudProductImages");

const matchProductImages = require("../utils/matchProductImages");

const router = express.Router();

function mediaFields(input,filter=false){
  const fields={};
  for(const [key,fallback] of [["department","Unassigned"],["mediaType","Product"]]){
    const value=input[key];
    if(value===undefined || (filter && value===""))continue;
    if(!Library.schema.path(key).enumValues.includes(value))invalid("Invalid "+key);
    fields[key]=filter && value===fallback?{$in:[value,null]}:value;
  }
  return fields;
}

function invalid(message) {
  const error = new Error(message);
  error.statusCode = 400;
  throw error;
}

function fail(res, error) {
  if (error.code === 11000) {
    return res.status(409).json({
      success: false,
      message: "Product name or alias already exists."
    });
  }

  if (
    error.statusCode === 400 ||
    error.name === "ValidationError" ||
    error.name === "CastError"
  ) {
    return res.status(400).json({
      success: false,
      message: error.message
    });
  }

  if (error.statusCode === 503) {
    return res.status(503).json({
      success: false,
      message: "Cloud photo upload failed. Please try again."
    });
  }

  console.error("PRODUCT IMAGE LIBRARY:", error);

  return res.status(500).json({
    success: false,
    message: "Unable to process image library request."
  });
}

async function validateCategories(categoryId, subCategoryId) {
  if (categoryId) {
    if (!mongoose.isValidObjectId(categoryId)) {
      invalid("Invalid category.");
    }

    const root = await Category.exists({
      _id: categoryId,
      parentCategory: null,
      isActive: true
    });

    if (!root) invalid("Active category not found.");
  }

  if (subCategoryId) {
    if (!categoryId || !mongoose.isValidObjectId(subCategoryId)) {
      invalid("Invalid subcategory.");
    }

    const child = await Category.exists({
      _id: subCategoryId,
      parentCategory: categoryId,
      isActive: true
    });

    if (!child) invalid("Subcategory does not belong to this category.");
  }
}

async function applyData(item, body, userId) {
  const metadata=mediaFields(body);
  if(!item.isNew && metadata.mediaType && metadata.mediaType!==item.mediaType)
    invalid("Media type cannot change after creation.");
  Object.assign(item,metadata);
  if (body.name !== undefined) {
    if (
      typeof body.name !== "string" ||
      !body.name.trim() ||
      body.name.trim().length > 150
    ) {
      invalid("Enter a valid product name.");
    }

    item.name = body.name.trim();
  }

  if (body.aliases !== undefined) {
    if (
      !Array.isArray(body.aliases) ||
      body.aliases.length > 30 ||
      body.aliases.some(value =>
        typeof value !== "string" ||
        !value.trim() ||
        value.length > 150
      )
    ) {
      invalid("Invalid product aliases.");
    }

    item.aliases = [...new Set(
      body.aliases.map(value => value.trim())
    )];
  }

  if (body.allowQuantityMatch !== undefined) {
    if (typeof body.allowQuantityMatch !== "boolean") {
      invalid("Invalid quantity matching option.");
    }

    item.allowQuantityMatch = body.allowQuantityMatch;
  }

  if (body.images !== undefined) {
    const result = buildProductImages({
      images: body.images
    });

    if (!result.images.length) {
      invalid("At least one image is required.");
    }

    item.images = result.images;
  }

  if (body.categoryId !== undefined) {
    item.categoryId = body.categoryId || null;
  }

  if (body.subCategoryId !== undefined) {
    item.subCategoryId = body.subCategoryId || null;
  }

  await validateCategories(
    item.categoryId,
    item.subCategoryId
  );

  if (body.images !== undefined) {
    item.images = await uploadProductImages(item.images);
  }

  item.updatedBy = userId;

  return item;
}

// Explicitly requested by an owner. No writes, asset downloads or address data.
router.get("/audit",protect,authorize("superadmin"),async(req,res)=>{
  try{
    const Product=require("../models/Product");
    const [legacy,variants,missing,broken,unassigned]=await Promise.all([
      Product.countDocuments({catalogBranch:null,reviewState:null}),
      Product.countDocuments({"variants.0":{$exists:true}}),
      Product.countDocuments({image:{$in:["",null]},"images.0":{$exists:false},imageLibraryId:null}),
      Product.aggregate([
        {$match:{imageLibraryId:{$ne:null}}},
        {$lookup:{from:Library.collection.name,localField:"imageLibraryId",foreignField:"_id",as:"asset"}},
        {$match:{$or:[{"asset.0":{$exists:false}},{"asset.isActive":false},{"asset.mediaType":{$nin:["Product",null]}}]}},
        {$count:"total"}
      ]),
      Library.countDocuments({department:{$in:[null,"Unassigned"]}})
    ]);
    res.json({success:true,counts:{legacy,variants,missing,broken:broken[0]?.total||0,unassigned}});
  }catch(error){fail(res,error)}
});

// AUTOMATIC IMAGE MATCH

router.get(
  "/match",
  protect,
  authorize("admin", "superadmin"),
  async (req, res) => {
    try {
      if (req.user.role === "admin") {
        try {
          await assertStoreAccess(
            req.user,
            req.get("X-Store-Id"),
            "MANAGE_PRODUCTS"
          );
        } catch {
          return res.status(403).json({
            success: false,
            message: "Store access denied."
          });
        }
      }

      const name = req.query.name;

      if (
        typeof name !== "string" ||
        name.length > 150 ||
        !name.trim()
      ) {
        return res.status(400).json({
          success: false,
          message: "Valid product name required."
        });
      }

      const match = await matchProductImages(name);

      res.set("Cache-Control", "private, no-store");

      return res.json({
        success: true,
        matched: Boolean(match),
        product: match || null
      });
    } catch (error) {
      return fail(res, error);
    }
  }
);

// SUPER ADMIN LIBRARY LIST

router.get(
  "/",
  protect,
  authorize("superadmin"),
  async (req, res) => {
    try {
      const page = Math.max(
        1,
        Math.min(10000, parseInt(req.query.page, 10) || 1)
      );

      const limit = 20;
      const filter = mediaFields(req.query,true);

      const query = typeof req.query.search === "string"
        ? req.query.search.trim().slice(0, 150)
        : "";

      if (query) {
        const escaped = Array.from(query).map(char =>
          "\\^$.*+?()[]{}|".includes(char)
            ? "\\" + char
            : char
        ).join("");

        filter.$or = [
          { name: { $regex: escaped, $options: "i" } },
          { aliases: { $regex: escaped, $options: "i" } }
        ];
      }

      if (req.query.categoryId) {
        if (!mongoose.isValidObjectId(req.query.categoryId)) {
          invalid("Invalid category filter.");
        }

        filter.categoryId = req.query.categoryId;
      }

      if (req.query.status === "active") {
        filter.isActive = true;
      } else if (req.query.status === "inactive") {
        filter.isActive = false;
      }

      const [products, total, libraryTotal, activeTotal] =
        await Promise.all([
        Library.find(filter)
          .select("-searchKeys").slice("images",1)
          .sort({ name: 1, _id: 1 })
          .skip((page - 1) * limit)
          .limit(limit)
          .lean(),

        Library.countDocuments(filter),
        Library.countDocuments(),
        Library.countDocuments({ isActive: true })
      ]);
      const uses=await require("../models/Product").aggregate([
        {$match:{imageLibraryId:{$in:products.map(p=>p._id)}}},
        {$group:{_id:"$imageLibraryId",count:{$sum:1}}}
      ]);
      const totals=new Map(uses.map(item=>[String(item._id),item.count]));
      for(const product of products){
        product.linkedProducts=totals.get(String(product._id))||0;
        const first=product.images?.[0];
        product.preview=typeof first==="string" && /^https:\/\//i.test(first)?first:null;
        delete product.images;
      }

      return res.json({
        success: true,
        products,
        total,
        libraryTotal,
        activeTotal,
        page,
        pages: Math.ceil(total / limit)
      });
    } catch (error) {
      return fail(res, error);
    }
  }
);

// SINGLE LIBRARY PRODUCT

router.get(
  "/:id",
  protect,
  authorize("superadmin"),
  async (req, res) => {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) {
        invalid("Invalid product ID.");
      }

      const product = await Library.findById(req.params.id)
        .select("-searchKeys")
        .lean();

      if (!product) {
        return res.status(404).json({
          success: false,
          message: "Library product not found."
        });
      }

      return res.json({ success: true, product });
    } catch (error) {
      return fail(res, error);
    }
  }
);

// CREATE LIBRARY PRODUCT

router.post(
  "/",
  protect,
  authorize("superadmin"),
  async (req, res) => {
    try {
      const item = new Library({
        createdBy: req.user.userId
      });

      await applyData(
        item,
        req.body,
        req.user.userId
      );

      await item.save();

      return res.status(201).json({
        success: true,
        product: item
      });
    } catch (error) {
      return fail(res, error);
    }
  }
);

// UPDATE LIBRARY PRODUCT

router.put(
  "/:id",
  protect,
  authorize("superadmin"),
  async (req, res) => {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) {
        invalid("Invalid product ID.");
      }

      const item = await Library.findById(req.params.id);

      if (!item) {
        return res.status(404).json({
          success: false,
          message: "Library product not found."
        });
      }

      await applyData(
        item,
        req.body,
        req.user.userId
      );

      await item.save();

      return res.json({
        success: true,
        product: item
      });
    } catch (error) {
      return fail(res, error);
    }
  }
);

// ACTIVATE OR DEACTIVATE

router.patch(
  "/:id/status",
  protect,
  authorize("superadmin"),
  async (req, res) => {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) {
        invalid("Invalid product ID.");
      }

      if (typeof req.body.isActive !== "boolean") {
        invalid("Invalid status.");
      }

      const item = await Library.findById(req.params.id);

      if (!item) {
        return res.status(404).json({
          success: false,
          message: "Library product not found."
        });
      }

      item.isActive = req.body.isActive;
      item.updatedBy = req.user.userId;

      await item.save();

      return res.json({
        success: true,
        product: item
      });
    } catch (error) {
      return fail(res, error);
    }
  }
);

module.exports = router;
