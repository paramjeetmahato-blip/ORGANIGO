const express = require("express");
const authenticateCustomer = require("../middleware/authenticateCustomer");

const router = express.Router();

// V1481_ADDRESS_INPUT_SECURITY
function validateAddressInput(req, res, next) {
  const body = req.body;

  const reject = message =>
    res.status(400).json({ success: false, message });

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return reject("Invalid address data.");
  }

  const limits = {
    label: 50,
    fullName: 100,
    phone: 10,
    houseNo: 100,
    floor: 50,
    area: 200,
    landmark: 200,
    city: 100,
    state: 100,
    pincode: 6
  };

  for (const [field, limit] of Object.entries(limits)) {
    if (body[field] === undefined) continue;

    if (typeof body[field] !== "string" ||
        body[field].length > limit) {
      return reject("Invalid " + field + ".");
    }
  }

  if (body.phone !== undefined && body.phone !== "" &&
      !/^[0-9]{10}$/.test(body.phone)) {
    return reject("Invalid mobile number.");
  }

  if (body.pincode !== undefined &&
      !/^[0-9]{6}$/.test(body.pincode)) {
    return reject("Invalid pincode.");
  }

  for (const field of ["isDefault", "selectForDelivery"]) {
    if (body[field] !== undefined &&
        typeof body[field] !== "boolean") {
      return reject("Invalid address preference.");
    }
  }

  const hasLat = body.latitude !== undefined;
  const hasLng = body.longitude !== undefined;

  if (hasLat !== hasLng) {
    return reject("Both location coordinates are required.");
  }

  if (hasLat && hasLng) {
    const valid = (value, min, max) =>
      (typeof value === "number" ||
        (typeof value === "string" &&
          /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(value.trim()))) &&
      Number.isFinite(Number(value)) &&
      Number(value) >= min &&
      Number(value) <= max;

    if (!valid(body.latitude, -90, 90) ||
        !valid(body.longitude, -180, 180)) {
      return reject("Invalid location coordinates.");
    }
  }

  return next();
}


router.use((req,res,next)=>{
  res.set("Cache-Control","private, no-store");
  next();
});

// =====================================
// One-time guest submissions. Only the signed-in requester can read a response.
const AddressRequest=require("../models/AddressRequest");
const {randomBytes,createHash}=require("node:crypto");
const {rateLimit}=require("express-rate-limit");
const digest=token=>createHash("sha256").update(token).digest("hex");
const unavailable=res=>res.status(410).json({message:"This link has expired, was cancelled or has already been used."});
const active=req=>({_id:req.params.id,owner:req.user._id,expiresAt:{$gt:new Date()}});

router.post("/requests",authenticateCustomer,rateLimit({windowMs:60000,limit:6}),async(req,res)=>{
  const token=randomBytes(32).toString("hex");
  const expiresAt=new Date(Date.now()+1800000);
  const row=await AddressRequest.create({owner:req.user._id,digest:digest(token),expiresAt});
  return res.status(201).json({id:row._id,token,expiresAt});
});
router.get("/requests/:id",authenticateCustomer,async(req,res)=>{
  if(!/^[a-f0-9]{24}$/.test(req.params.id))return unavailable(res);
  const row=await AddressRequest.findOne(active(req)).select("answer expiresAt").lean();
  if(!row)return unavailable(res);
  return res.json({answer:row.answer||null,expiresAt:row.expiresAt});
});
router.delete("/requests/:id",authenticateCustomer,async(req,res)=>{
  if(!/^[a-f0-9]{24}$/.test(req.params.id))return unavailable(res);
  await AddressRequest.deleteOne(active(req));
  return res.json({success:true});
});
router.post("/requests/respond",rateLimit({windowMs:60000,limit:20}),validateAddressInput,async(req,res)=>{
  const {token,latitude,longitude}=req.body;
  if(typeof token!=="string" || !/^[a-f0-9]{64}$/.test(token))return unavailable(res);
  const answer={latitude,longitude};
  for(const field of ["houseNo","floor","landmark","area","city","state","pincode"])
    answer[field]=req.body[field]?.trim()||"";
  if(!Number.isFinite(latitude)||!Number.isFinite(longitude)||latitude<6||latitude>38||longitude<68||longitude>98||
     !answer.houseNo||!answer.area||!answer.city||!answer.state||!/^\d{6}$/.test(answer.pincode))
    return res.status(400).json({message:"Check your address, PIN and map location."});
  const result=await AddressRequest.updateOne({digest:digest(token),expiresAt:{$gt:new Date()},answer:{$exists:false}},{$set:{answer}});
  if(!result.modifiedCount)return unavailable(res);
  return res.json({success:true});
});

// GET ALL SAVED ADDRESSES
// =====================================

router.get("/", authenticateCustomer, async (req, res) => {
  try {
    const addresses = req.user.addresses || [];

    const selectedAddress = (req.user.selectedAddressId && addresses.id(req.user.selectedAddressId))
      || addresses.find(address => address.isDefault) || addresses[0] || null;

    return res.json({
      success: true,
      addresses,
      selectedAddressId: selectedAddress?._id || null,
      selectedAddress: selectedAddress || null,
    });
  } catch (error) {
    console.error("Get Addresses Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load addresses.",
    });
  }
});

// =====================================
// ADD NEW ADDRESS
// =====================================

router.post("/", authenticateCustomer, validateAddressInput, async (req, res) => {
  try {
    const {
      label,
      fullName,
      phone,
      houseNo,
      floor,
      area,
      landmark,
      city,
      state,
      pincode,
      latitude,
      longitude,
      isDefault,
    } = req.body;

    if (!fullName || !houseNo || !area || !city || !pincode) {
      return res.status(400).json({
        success: false,
        message: "Please fill all required address fields.",
      });
    }

    if (phone && !/^[0-9]{10}$/.test(phone)) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid 10-digit mobile number.",
      });
    }

    const shouldBeDefault =
      isDefault === true || req.user.addresses.length === 0;

    if (shouldBeDefault) {
      req.user.addresses.forEach((address) => {
        address.isDefault = false;
      });
    }

    req.user.addresses.push({
      label: label || "Home",
      fullName,
      phone,
      houseNo,
      floor: floor || "",
      area,
      landmark,
      city,
      state,
      pincode,
      latitude,
      longitude,
      isDefault: shouldBeDefault,
    });

    const newAddress =
      req.user.addresses[req.user.addresses.length - 1];

    // Select the first address or an explicit checkout choice
    if (shouldBeDefault || !req.user.selectedAddressId || req.body.selectForDelivery === true) {
      req.user.selectedAddressId = newAddress._id;
    }

    await req.user.save();

    return res.status(201).json({
      success: true,
      message: "Address saved successfully.",
      addresses: req.user.addresses,
      selectedAddressId: req.user.selectedAddressId,
      selectedAddress: req.user.addresses.id(
        req.user.selectedAddressId
      ),
    });
  } catch (error) {
    console.error("Add Address Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to save address.",
    });
  }
});

// =====================================
// UPDATE EXISTING ADDRESS
// =====================================

router.put("/:addressId", authenticateCustomer, validateAddressInput, async (req, res) => {
  try {
    const address = req.user.addresses.id(req.params.addressId);

    if (!address) {
      return res.status(404).json({
        success: false,
        message: "Address not found.",
      });
    }

    const allowedFields = [
      "label",
      "fullName",
      "phone",
      "houseNo",
      "floor",
      "area",
      "landmark",
      "city",
      "state",
      "pincode",
      "latitude",
      "longitude",
    ];

    allowedFields.forEach((field) => {
      if (req.body[field] !== undefined) {
        address[field] = req.body[field];
      }
    });

    if (req.body.selectForDelivery === true || req.body.isDefault === true) {
      req.user.selectedAddressId = address._id;
    }

    // Update default address if requested
    if (req.body.isDefault === true) {
      req.user.addresses.forEach((item) => {
        item.isDefault =
          item._id.toString() === req.params.addressId;
      });
    }

    await req.user.save();

    const selectedAddress = req.user.selectedAddressId
      ? req.user.addresses.id(req.user.selectedAddressId)
      : null;

    return res.json({
      success: true,
      message: "Address updated successfully.",
      addresses: req.user.addresses,
      selectedAddressId: req.user.selectedAddressId || null,
      selectedAddress: selectedAddress || null,
    });
  } catch (error) {
    console.error("Update Address Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update address.",
    });
  }
});

// =====================================
// DELETE ADDRESS
// =====================================

router.delete("/:addressId", authenticateCustomer, async (req, res) => {
  try {
    const address = req.user.addresses.id(req.params.addressId);

    if (!address) {
      return res.status(404).json({
        success: false,
        message: "Address not found.",
      });
    }

    const wasDefault = address.isDefault;

    const wasSelected =
      req.user.selectedAddressId &&
      req.user.selectedAddressId.toString() ===
        req.params.addressId;

    address.deleteOne();

    // Select another address if selected address is deleted
    if (wasSelected) {
      const fallbackAddress =
        req.user.addresses.find((item) => item.isDefault) ||
        req.user.addresses[0] ||
        null;

      req.user.selectedAddressId = fallbackAddress
        ? fallbackAddress._id
        : null;
    }

    // Set another address as default if needed
    if (wasDefault && req.user.addresses.length > 0) {
      const alreadyDefault = req.user.addresses.find(
        (item) => item.isDefault
      );

      if (!alreadyDefault) {
        req.user.addresses[0].isDefault = true;
      }
    }

    await req.user.save();

    const selectedAddress = req.user.selectedAddressId
      ? req.user.addresses.id(req.user.selectedAddressId)
      : null;

    return res.json({
      success: true,
      message: "Address deleted successfully.",
      addresses: req.user.addresses,
      selectedAddressId: req.user.selectedAddressId || null,
      selectedAddress: selectedAddress || null,
    });
  } catch (error) {
    console.error("Delete Address Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to delete address.",
    });
  }
});

// =====================================
// SET DEFAULT ADDRESS
// =====================================

router.patch("/:addressId/default", authenticateCustomer, async (req, res) => {
  try {
    const address = req.user.addresses.id(req.params.addressId);

    if (!address) {
      return res.status(404).json({
        success: false,
        message: "Address not found.",
      });
    }

    req.user.addresses.forEach((item) => {
      item.isDefault =
        item._id.toString() === req.params.addressId;
    });

    req.user.selectedAddressId = address._id;
    await req.user.save();

    return res.json({
      success: true,
      message: "Default address updated successfully.",
      selectedAddress: address,
      addresses: req.user.addresses,
      selectedAddressId: req.user.selectedAddressId || null,
    });
  } catch (error) {
    console.error("Default Address Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update default address.",
    });
  }
});

// =====================================
// SELECT ADDRESS
// =====================================

router.patch("/:addressId/select", authenticateCustomer, async (req, res) => {
  try {
    const address = req.user.addresses.id(req.params.addressId);

    if (!address) {
      return res.status(404).json({
        success: false,
        message: "Address not found.",
      });
    }

    // Save selected address ID in MongoDB
    req.user.selectedAddressId = address._id;

    await req.user.save();

    return res.json({
      success: true,
      message: "Delivery address selected successfully.",
      selectedAddressId: req.user.selectedAddressId,
      selectedAddress: address,
      addresses: req.user.addresses,
    });
  } catch (error) {
    console.error("Select Address Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to select address.",
    });
  }
});

// =====================================
// EXPORT ROUTER
// =====================================

module.exports = router;