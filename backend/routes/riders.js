const express = require("express");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const User = require("../models/User");
const Branch = require("../models/Branch");
const RiderProfile = require("../models/RiderProfile");

const { protect, authorize } = require("../middleware/auth");
const { businessId } = require("../utils/businessId");

const {
  getAuthorizedStores,
  assertStoreAccess,
} = require("../middleware/storeAccess");

const Organization = require("../models/Organization");
const Order = require("../models/Order");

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

  return res.status(error.statusCode || error.status || 500).json({
    success: false,
    message: (error.statusCode || error.status)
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

        const organization = await Organization.exists({
          _id: profile.organizationId,
          isActive: true,
          approvalStatus: "APPROVED",
        });

        if (!organization) {
          reject("Assigned organization is unavailable.", 403);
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

router.use(protect, authorize("admin", "superadmin"));

// GET ACTIVE STORES

router.get("/stores", async (req, res) => {
  try {
    const stores = await getAuthorizedStores(
      req.user,
      "MANAGE_DELIVERY",
      { allowSuperAdmin: true }
    );

    stores.sort((a, b) =>
      a.branchName.localeCompare(b.branchName)
    );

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
    const stores = await getAuthorizedStores(
      req.user,
      "MANAGE_DELIVERY",
      { allowSuperAdmin: true }
    );

    if (!stores.length) {
      return res.json({
        success: true,
        riders: [],
      });
    }

    const riders = await RiderProfile.find({
      $or: stores.map(store => ({
        organizationId: store.organizationId,
        branchId: store._id,
      })),
    })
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
    if (req.user.role !== "admin") {
      reject("Only authorized store staff can register riders.", 403);
    }
    const {
      name,
      phone,
      password,
      branchId,
      vehicleType,
      vehicleNumber = "",
      registrationCategory,
      drivingLicenceNumber = "",
      drivingLicenceExpiry = "",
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
      !["BIKE", "SCOOTER", "ELECTRIC_BIKE", "ELECTRIC_SCOOTER", "CYCLE", "E_CYCLE", "OTHER"].includes(vehicleType)
    ) {
      reject("Select a valid vehicle type.");
    }

    const electric = [
      "ELECTRIC_BIKE", "ELECTRIC_SCOOTER", "E_CYCLE"
    ].includes(vehicleType);

    const category = vehicleType === "CYCLE"
      ? "EXEMPT"
      : electric ? registrationCategory : "REGISTERED";

    if (!["REGISTERED", "EXEMPT"].includes(category)) {
      reject("Select vehicle registration category.");
    }

    const registered = category === "REGISTERED";
    let licenceExpiry = null;

    if (registered) {
      if (
        typeof vehicleNumber !== "string" ||
        !/^[A-Z0-9 -]{4,20}$/i.test(vehicleNumber.trim())
      ) {
        reject("Valid vehicle registration number is required.");
      }

      if (
        typeof drivingLicenceNumber !== "string" ||
        !/^[A-Z0-9 -]{8,30}$/i.test(drivingLicenceNumber.trim())
      ) {
        reject("Valid driving licence number is required.");
      }

      if (
        typeof drivingLicenceExpiry !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(drivingLicenceExpiry)
      ) {
        reject("Enter driving licence expiry date.");
      }

      licenceExpiry = new Date(drivingLicenceExpiry + "T00:00:00Z");
      const today = new Date();
      today.setUTCHours(0, 0, 0, 0);

      if (
        !Number.isFinite(licenceExpiry.getTime()) ||
        licenceExpiry.toISOString().slice(0, 10) !== drivingLicenceExpiry ||
        licenceExpiry < today
      ) {
        reject("Driving licence expiry is invalid or expired.");
      }
    }

    const passwordHash = await bcrypt.hash(password, 12);

    session = await mongoose.startSession();

    let createdUser;
    let createdProfile;

    await session.withTransaction(async () => {
      const branch = await assertStoreAccess(
        req.user,
        branchId,
        "MANAGE_DELIVERY",
        { session }
      );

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
          vehicleNumber: registered
            ? vehicleNumber.trim().toUpperCase() : "",
          registrationCategory: category,
          drivingLicenceNumber: registered
            ? drivingLicenceNumber.trim().toUpperCase() : "",
          drivingLicenceExpiry: licenceExpiry,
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

      const authorizedStore = await assertStoreAccess(
        req.user,
        profile.branchId,
        "MANAGE_DELIVERY",
        {
          session,
          allowSuperAdmin: accountStatus === "SUSPENDED",
        }
      );

      if (
        String(authorizedStore.organizationId) !==
        String(profile.organizationId)
      ) {
        reject("Rider store mapping is invalid.", 403);
      }

      if (
        accountStatus === "ACTIVE" &&
        req.user.role !== "admin"
      ) {
        reject("Only authorized store staff can approve riders.", 403);
      }

      if (accountStatus === "SUSPENDED") {
        const activeOrder = await Order.exists({
          riderId: profile.userId,
          status: {
            $nin: ["Delivered", "Cancelled"],
          },
        }).session(session);

        if (activeOrder) {
          reject(
            "Reassign active deliveries before suspending this rider.",
            409
          );
        }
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
