const express = require("express");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const User = require("../models/User");
const Branch = require("../models/Branch");
const RiderProfile = require("../models/RiderProfile");

const { protect, authorize } = require("../middleware/auth");
const { businessId } = require("../utils/businessId");

const router = express.Router();

const validId = (id) =>
  typeof id === "string" && /^[a-fA-F0-9]{24}$/.test(id);

const fail = (res, error) => {
  if (error.code === 11000) {
    return res.status(409).json({
      success: false,
      message: "Mobile number or rider profile already exists.",
    });
  }

  console.error("Rider Management:", error.message);

  return res.status(error.statusCode || 500).json({
    success: false,
    message: error.statusCode
      ? error.message
      : "Unable to complete rider operation.",
  });
};

const reject = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  throw error;
};

// =====================================
// GET RIDER'S OWN PROFILE
// =====================================

router.get(
  "/me",
  protect,
  authorize("rider"),
  async (req, res) => {
    try {
      const profile = await RiderProfile.findOne({
        userId: req.user.userId,
      })
        .populate("branchId", "branchName branchCode address isActive")
        .populate("userId", "name phone role isActive");

      if (!profile) {
        reject("Rider profile not found.", 404);
      }

      return res.json({
        success: true,
        riderId: businessId("rider", req.user.userId),
        profile,
      });
    } catch (error) {
      return fail(res, error);
    }
  }
);

// =====================================
// RIDER DUTY STATUS
// =====================================

router.patch(
  "/me/duty",
  protect,
  authorize("rider"),
  async (req, res) => {
    try {
      const { dutyStatus } = req.body;

      if (!["ONLINE", "OFFLINE"].includes(dutyStatus)) {
        reject("Invalid duty status.");
      }

      const profile = await RiderProfile.findOne({
        userId: req.user.userId,
        accountStatus: "ACTIVE",
      });

      if (!profile) {
        reject("Rider account is not approved.", 403);
      }

      if (dutyStatus === "ONLINE") {
        const branch = await Branch.exists({
          _id: profile.branchId,
          organizationId: profile.organizationId,
          isActive: true,
        });

        if (!branch) {
          reject("Assigned store is inactive.", 403);
        }
      }

      const updated = await RiderProfile.findOneAndUpdate(
        {
          _id: profile._id,
          accountStatus: "ACTIVE",
        },
        { $set: { dutyStatus } },
        { new: true, runValidators: true }
      );

      if (!updated) {
        reject("Rider account is no longer active.", 403);
      }

      return res.json({
        success: true,
        dutyStatus: updated.dutyStatus,
      });
    } catch (error) {
      return fail(res, error);
    }
  }
);

// =====================================
// SUPER ADMIN MANAGEMENT
// =====================================

router.use(protect, authorize("superadmin"));

// GET ACTIVE STORES

router.get("/stores", async (req, res) => {
  try {
    const stores = await Branch.find({
      isActive: true,
    })
      .select("branchName branchCode organizationId address")
      .sort({ branchName: 1 });

    return res.json({
      success: true,
      stores,
    });
  } catch (error) {
    return fail(res, error);
  }
});

// GET ALL RIDERS

router.get("/", async (req, res) => {
  try {
    const riders = await RiderProfile.find()
      .populate("userId", "name phone role isActive")
      .populate("branchId", "branchName branchCode")
      .sort({ createdAt: -1 });

    return res.json({
      success: true,
      riders: riders.map((rider) => ({
        ...rider.toJSON(),
        riderId: rider.userId
          ? businessId("rider", rider.userId._id)
          : null,
      })),
    });
  } catch (error) {
    return fail(res, error);
  }
});

// REGISTER NEW RIDER

router.post("/", async (req, res) => {
  let session;

  try {
    const {
      name,
      phone,
      password,
      branchId,
      vehicleType,
      vehicleNumber = "",
    } = req.body;

    if (
      typeof name !== "string" ||
      name.trim().length < 3 ||
      name.trim().length > 100
    ) {
      reject("Enter a valid rider name.");
    }

    if (
      typeof phone !== "string" ||
      !/^[6-9]\d{9}$/.test(phone)
    ) {
      reject("Enter a valid mobile number.");
    }

    if (
      typeof password !== "string" ||
      password.length < 8 ||
      Buffer.byteLength(password, "utf8") > 72
    ) {
      reject("Password must be at least 8 characters and at most 72 bytes.");
    }

    if (!validId(branchId)) {
      reject("Select a valid store.");
    }

    if (
      !["BIKE", "SCOOTER", "CYCLE", "OTHER"].includes(vehicleType)
    ) {
      reject("Select a valid vehicle type.");
    }

    if (
      typeof vehicleNumber !== "string" ||
      vehicleNumber.length > 20
    ) {
      reject("Invalid vehicle number.");
    }

    if (
      ["BIKE", "SCOOTER"].includes(vehicleType) &&
      !vehicleNumber.trim()
    ) {
      reject("Vehicle registration number is required.");
    }

    const passwordHash = await bcrypt.hash(password, 12);

    session = await mongoose.startSession();

    let createdUser;
    let createdProfile;

    await session.withTransaction(async () => {
      const branch = await Branch.findOne({
        _id: branchId,
        isActive: true,
      }).session(session);

      if (!branch) {
        reject("Selected store is unavailable.", 404);
      }

      const existingUser = await User.exists({
        phone,
      }).session(session);

      if (existingUser) {
        reject("Mobile number is already registered.", 409);
      }

      [createdUser] = await User.create(
        [{
          name: name.trim(),
          phone,
          password: passwordHash,
          role: "rider",
          isActive: false,
        }],
        { session }
      );

      [createdProfile] = await RiderProfile.create(
        [{
          userId: createdUser._id,
          organizationId: branch.organizationId,
          branchId: branch._id,
          vehicleType,
          vehicleNumber: vehicleNumber.trim().toUpperCase(),
          accountStatus: "PENDING",
          verificationStatus: "PENDING",
          dutyStatus: "OFFLINE",
          createdBy: req.user.userId,
        }],
        { session }
      );
    });

    return res.status(201).json({
      success: true,
      message: "Rider registered. Approval is required.",
      riderId: businessId("rider", createdUser._id),
      profileId: createdProfile._id,
    });
  } catch (error) {
    return fail(res, error);
  } finally {
    if (session) await session.endSession();
  }
});

// APPROVE / SUSPEND RIDER

router.patch("/:id/status", async (req, res) => {
  let session;

  try {
    const { accountStatus } = req.body;

    if (!validId(req.params.id)) {
      reject("Invalid rider profile ID.");
    }

    if (!["ACTIVE", "SUSPENDED"].includes(accountStatus)) {
      reject("Invalid account status.");
    }

    session = await mongoose.startSession();

    await session.withTransaction(async () => {
      const profile = await RiderProfile.findById(
        req.params.id
      ).session(session);

      if (!profile) {
        reject("Rider not found.", 404);
      }

      if (accountStatus === "ACTIVE") {
        const branch = await Branch.exists({
          _id: profile.branchId,
          organizationId: profile.organizationId,
          isActive: true,
        }).session(session);

        if (!branch) {
          reject("Assigned store is inactive.", 409);
        }
      }

      const user = await User.findOne({
        _id: profile.userId,
        role: "rider",
      }).session(session);

      if (!user) {
        reject("Rider login account not found.", 404);
      }

      profile.accountStatus = accountStatus;
      profile.dutyStatus = "OFFLINE";

      if (accountStatus === "ACTIVE") {
        profile.approvedBy = req.user.userId;
        profile.approvedAt = new Date();
      }

      user.isActive = accountStatus === "ACTIVE";

      await profile.save({ session });
      await user.save({ session });
    });

    return res.json({
      success: true,
      message: "Rider account status updated.",
    });
  } catch (error) {
    return fail(res, error);
  } finally {
    if (session) await session.endSession();
  }
});

module.exports = router;
