const testingOtp = require("../config/testingOtp");
const express = require("express");

const User = require("../models/User");
const authenticateCustomer = require("../middleware/authenticateCustomer");

const crypto = require("crypto");
const mongoose = require("mongoose");

const Order = require("../models/Order");
const Organization = require("../models/Organization");
const OrganizationMember = require("../models/OrganizationMember");
const AccountDeletionOTP = require("../models/AccountDeletionOTP");

const router = express.Router();

// =====================================
// GET CUSTOMER PROFILE
// =====================================

router.get("/profile", authenticateCustomer, async (req, res) => {
  try {
    return res.json({
      success: true,
      message: "Customer profile loaded successfully.",
      user: {
        id: req.user._id,
        name: req.user.name,
        phone: req.user.phone,
        email: req.user.email || "",
        role: req.user.role,
      },
    });

  } catch (error) {
    console.error("Get Profile Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load customer profile.",
    });
  }
});

// =====================================
// UPDATE CUSTOMER PROFILE
// =====================================

router.put("/profile", authenticateCustomer, async (req, res) => {
  try {
    // Validate request body
    if (
      !req.body ||
      typeof req.body !== "object" ||
      Array.isArray(req.body)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid profile data.",
      });
    }

    // Allow only name and email
    const allowedFields = ["name", "email"];
    const receivedFields = Object.keys(req.body);

    const invalidFields = receivedFields.filter(
      (field) => !allowedFields.includes(field)
    );

    if (invalidFields.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Only name and email can be updated.",
      });
    }

    const { name, email } = req.body;

    // Validate name
    if (typeof name !== "string" || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: "Name is required.",
      });
    }

    const cleanName = name.trim();

    if (cleanName.length > 60) {
      return res.status(400).json({
        success: false,
        message: "Name cannot exceed 60 characters.",
      });
    }

    // Validate email
    if (email !== undefined && typeof email !== "string") {
      return res.status(400).json({
        success: false,
        message: "Invalid email address.",
      });
    }

    const cleanEmail = (email || "").trim().toLowerCase();

    if (cleanEmail) {
      const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

      if (!emailPattern.test(cleanEmail)) {
        return res.status(400).json({
          success: false,
          message: "Please enter a valid email address.",
        });
      }
    }

    // Update only permitted fields
    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      {
        $set: {
          name: cleanName,
          email: cleanEmail,
        },
      },
      {
        returnDocument: "after",
        runValidators: true,
      }
    ).select(
      "-password -otpHash -otpExpiresAt -otpPurpose -otpAttempts -otpLastSentAt"
    );

    if (!updatedUser) {
      return res.status(404).json({
        success: false,
        message: "Customer not found.",
      });
    }

    return res.json({
      success: true,
      message: "Profile updated successfully!",
      user: {
        id: updatedUser._id,
        name: updatedUser.name,
        phone: updatedUser.phone,
        email: updatedUser.email || "",
        role: updatedUser.role,
      },
    });

  } catch (error) {
    console.error("Update Profile Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update profile.",
    });
  }
});

// =====================================
// ACCOUNT DELETION - REQUEST OTP
// =====================================

router.post(
  "/account-deletion/request-otp",
  authenticateCustomer,
  async (req, res) => {
    try {
      const user = await User.findById(req.user._id);

      if (!user || user.role !== "customer" || !user.isActive) {
        return res.status(403).json({
          success: false,
          message: "Customer account is unavailable.",
        });
      }

      // Production OTP requires a real SMS gateway.
      if (
        !testingOtp(User.db.name)
      ) {
        return res.status(503).json({
          success: false,
          message: "Account deletion OTP service is not configured.",
        });
      }

      // Block deletion if active orders exist.
      const activeOrder = await Order.findOne({
        userId: user._id,
        status: { $nin: ["Delivered", "Cancelled"] },
      }).select("_id orderId status");

      if (activeOrder) {
        return res.status(400).json({
          success: false,
          message: "Please complete or cancel your active orders before deleting your account.",
          orderId: activeOrder.orderId,
          orderStatus: activeOrder.status,
        });
      }

      // Protect organization owners and members.
      const [ownedOrganization, membership] = await Promise.all([
        Organization.findOne({ ownerId: user._id }).select("_id"),
        OrganizationMember.findOne({ userId: user._id }).select("_id"),
      ]);

      if (ownedOrganization || membership) {
        return res.status(403).json({
          success: false,
          message: "This account is linked to an organization and cannot be deleted directly.",
        });
      }

      // Check resend cooldown.
      const existingOTP = await AccountDeletionOTP.findOne({
        userId: user._id,
      });

      if (
        existingOTP &&
        Date.now() - existingOTP.lastSentAt.getTime() < 60000
      ) {
        return res.status(429).json({
          success: false,
          message: "Please wait 60 seconds before requesting another OTP.",
        });
      }

      const otp = crypto.randomInt(100000, 1000000).toString();

      const secret = process.env.JWT_SECRET;

      if (!secret) {
        return res.status(500).json({
          success: false,
          message: "Server security configuration is missing.",
        });
      }

      const otpHash = crypto
        .createHmac("sha256", secret)
        .update(otp)
        .digest("hex");

      await AccountDeletionOTP.findOneAndUpdate(
        { userId: user._id },
        {
          $set: {
            phone: user.phone,
            otpHash,
            expiresAt: new Date(Date.now() + 5 * 60 * 1000),
            attempts: 0,
            lastSentAt: new Date(),
          },
        },
        {
          upsert: true,
          returnDocument: "after",
          runValidators: true,
        }
      );

      return res.json({
        success: true,
        message: "Account deletion OTP generated successfully.",
        devOtp: otp,
      });
    } catch (error) {
      console.error("Account Deletion OTP Error:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to generate account deletion OTP.",
      });
    }
  }
);

// =====================================
// ACCOUNT DELETION - VERIFY OTP
// =====================================

router.post(
  "/account-deletion/verify-otp",
  authenticateCustomer,
  async (req, res) => {
    const session = await mongoose.startSession();

    try {
      const { otp, confirmDelete } = req.body;

      if (
        typeof otp !== "string" ||
        !/^\d{6}$/.test(otp)
      ) {
        return res.status(400).json({
          success: false,
          message: "Enter a valid six-digit OTP.",
        });
      }

      if (confirmDelete !== true) {
        return res.status(400).json({
          success: false,
          message: "Please confirm that you want to delete your account.",
        });
      }

      const user = await User.findById(req.user._id);

      if (!user || user.role !== "customer" || !user.isActive) {
        return res.status(403).json({
          success: false,
          message: "Customer account is unavailable.",
        });
      }

      const pending = await AccountDeletionOTP.findOne({
        userId: user._id,
        phone: user.phone,
      });

      if (!pending) {
        return res.status(404).json({
          success: false,
          message: "Deletion OTP not found. Please request a new OTP.",
        });
      }

      if (pending.expiresAt < new Date()) {
        await AccountDeletionOTP.deleteOne({ _id: pending._id });

        return res.status(400).json({
          success: false,
          message: "OTP expired. Please request a new OTP.",
        });
      }

      if (pending.attempts >= 5) {
        await AccountDeletionOTP.deleteOne({ _id: pending._id });

        return res.status(429).json({
          success: false,
          message: "Too many incorrect attempts. Request a new OTP.",
        });
      }

      const secret = process.env.JWT_SECRET;

      if (!secret) {
        return res.status(500).json({
          success: false,
          message: "Server security configuration is missing.",
        });
      }

      const submittedHash = crypto
        .createHmac("sha256", secret)
        .update(otp)
        .digest("hex");

      const isValid =
        submittedHash.length === pending.otpHash.length &&
        crypto.timingSafeEqual(
          Buffer.from(submittedHash, "hex"),
          Buffer.from(pending.otpHash, "hex")
        );

      if (!isValid) {
        pending.attempts += 1;
        await pending.save();

        return res.status(400).json({
          success: false,
          message: "Incorrect OTP.",
        });
      }

      // Recheck orders and organization links before deletion.
      const [activeOrder, ownedOrganization, membership] =
        await Promise.all([
          Order.findOne({
            userId: user._id,
            status: { $nin: ["Delivered", "Cancelled"] },
          }).select("_id"),

          Organization.findOne({
            ownerId: user._id,
          }).select("_id"),

          OrganizationMember.findOne({
            userId: user._id,
          }).select("_id"),
        ]);

      if (activeOrder || ownedOrganization || membership) {
        await AccountDeletionOTP.deleteOne({ _id: pending._id });

        return res.status(403).json({
          success: false,
          message: "Account deletion is blocked because an active order or organization link exists.",
        });
      }

      // Preserve order records, but remove the customer account link.
      await session.withTransaction(async () => {
        await Order.updateMany(
          { userId: user._id },
          {
            $set: {
              userId: null,
            },
          },
          { session }
        );

        await AccountDeletionOTP.deleteOne(
          { _id: pending._id },
          { session }
        );

        await User.deleteOne(
          { _id: user._id },
          { session }
        );
      });

      return res.json({
        success: true,
        message: "Your account has been deleted successfully.",
      });
    } catch (error) {
      console.error("Account Deletion Error:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to delete your account.",
      });
    } finally {
      await session.endSession();
    }
  }
);

module.exports = router;