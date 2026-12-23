const express = require("express");
const router = express.Router();

const DeliverySettings = require("../models/DeliverySettings");
const { protect, authorize } = require("../middleware/auth");

// =================================
// GET DELIVERY SETTINGS
// PUBLIC API
// =================================

async function getSettings(req,res) {
  try {
    let settings = await DeliverySettings.findOne({
      storeCode: "CHAIBASA_MAIN",
    });

    // CREATE DEFAULT SETTINGS IF NOT FOUND
    if (!settings) {
      settings = await DeliverySettings.create({
        storeCode: "CHAIBASA_MAIN",
        storeName: "ORGANIGO Chaibasa",
        hubLatitude: 22.5504,
        hubLongitude: 85.8025,
        deliveryRadiusKm: 10,
        isDeliveryActive: true,
      });
    }

    if (!req.user && process.env.COMMERCE_BRANCH_ID) {
      const commerce=require("../config/commerce");
      const shop=await commerce.store();
      settings={...await commerce.delivery(shop),storeCode:shop.scope};
    }
    const zones = req.user ? [] : (await require("../config/marketplace").published()).map(b=>({
      latitude:b.location.latitude,longitude:b.location.longitude,radius:b.deliveryRadiusKm
    }));
    const {storeCode,storeName,hubLatitude,hubLongitude,deliveryRadiusKm,isDeliveryActive} = settings;
    res.status(200).json({
      success: true,
      settings:req.user ? settings : {zones,storeCode,storeName,hubLatitude,hubLongitude,deliveryRadiusKm,isDeliveryActive},
    });
  } catch (error) {
    console.error("Get Delivery Settings Error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to fetch delivery settings.",
    });
  }
}
router.get("/",getSettings);
router.get("/admin",protect,authorize("superadmin"),getSettings);

// =================================
// UPDATE DELIVERY SETTINGS
// ADMIN / SUPERADMIN ONLY
// =================================

router.patch(
  "/",
  protect,
  authorize("superadmin"),
  async (req, res) => {
    try {
      const {
        deliveryRadiusKm,
        isDeliveryActive,
        hubLatitude,
        hubLongitude,
      } = req.body;

      const updates = {};
      for (const field of ["storeName","address","city","state","pincode"]) {
        const value = req.body[field];
        if (value === undefined) continue;
        if (typeof value !== "string" || value.trim().length > (field==="address"?300:90) ||
            (field === "pincode" ? (value && !/^[0-9]{6}$/.test(value)) : !value.trim())) {
          return res.status(400).json({success:false,message:"Please check "+field+"."});
        }
        updates[field] = value.trim();
      }

      if (deliveryRadiusKm !== undefined) {
        const radius = Number(deliveryRadiusKm);

        if (!Number.isFinite(radius) || radius < 1 || radius > 100) {
          return res.status(400).json({
            success: false,
            message: "Delivery radius must be between 1 and 100 KM.",
          });
        }

        updates.deliveryRadiusKm = radius;
      }

      if (isDeliveryActive !== undefined) {
        if (typeof isDeliveryActive !== "boolean") {
          return res.status(400).json({
            success: false,
            message: "Invalid delivery availability setting.",
          });
        }

        updates.isDeliveryActive = isDeliveryActive;
      }

      if (hubLatitude !== undefined) {
        const lat = Number(hubLatitude);

        if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
          return res.status(400).json({
            success: false,
            message: "Invalid hub latitude.",
          });
        }

        updates.hubLatitude = lat;
      }

      if (hubLongitude !== undefined) {
        const lng = Number(hubLongitude);

        if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
          return res.status(400).json({
            success: false,
            message: "Invalid hub longitude.",
          });
        }

        updates.hubLongitude = lng;
      }

      if (Object.keys(updates).length === 0) {
        return res.status(400).json({
          success: false,
          message: "No valid settings provided.",
        });
      }

      const settings = await DeliverySettings.findOneAndUpdate(
        { storeCode: "CHAIBASA_MAIN" },
        {
          $set: updates,

        },
        {
          returnDocument: "after",
          upsert: true,
          runValidators: true,
          setDefaultsOnInsert: true,
        }
      );

      res.status(200).json({
        success: true,
        message: "Delivery settings updated successfully!",
        settings,
      });
    } catch (error) {
      console.error("Update Delivery Settings Error:", error);

      res.status(500).json({
        success: false,
        message: "Unable to update delivery settings.",
      });
    }
  }
);

module.exports = router;