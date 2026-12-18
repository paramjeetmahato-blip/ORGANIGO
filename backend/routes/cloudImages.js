
const express = require("express");
const { rateLimit } = require("express-rate-limit");

const { protect, authorize } = require("../middleware/auth");
const { assertStoreAccess } = require("../middleware/storeAccess");

const {
  isCloudConfigured,
  uploadProductImages
} = require("../utils/cloudProductImages");

const router = express.Router();

const uploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Upload limit reached. Please try again later."
  }
});

router.post(
  "/upload",
  protect,
  authorize("admin", "superadmin"),
  uploadLimiter,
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

      if (!isCloudConfigured()) {
        return res.status(503).json({
          success: false,
          message: "Cloud image storage is unavailable."
        });
      }

      const images = req.body?.images;

      if (
        !Array.isArray(images) ||
        images.length < 1 ||
        images.length > 4 ||
        images.some(image =>
          typeof image !== "string" ||
          !image.startsWith("data:image/")
        )
      ) {
        return res.status(400).json({
          success: false,
          message: "Provide one to four valid image files."
        });
      }

      const uploaded = await uploadProductImages(images);

      res.set("Cache-Control", "private, no-store");

      return res.status(201).json({
        success: true,
        images: uploaded,
        image: uploaded[0]
      });

    } catch (error) {
      const status = error.statusCode === 400 ? 400 : 503;

      return res.status(status).json({
        success: false,
        message: status === 400
          ? error.message
          : "Unable to upload photos. Please try again."
      });
    }
  }
);

module.exports = router;
