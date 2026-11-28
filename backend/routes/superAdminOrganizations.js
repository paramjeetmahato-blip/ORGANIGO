const express = require("express");
const mongoose = require("mongoose");

const router = express.Router();

const Organization = require("../models/Organization");
const { protect, authorize } = require("../middleware/auth");

// =====================================
// SUPER ADMIN SECURITY
// =====================================

router.use(protect, authorize("superadmin"));

// =====================================
// GET: PENDING ORGANIZATIONS
// =====================================

router.get("/pending", async (req, res) => {
  try {
    const organizations = await Organization.find({
      approvalStatus: "PENDING",
    })
      .populate("ownerId", "name phone email")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: organizations.length,
      organizations,
    });
  } catch (error) {
    console.error("Pending Organizations Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch pending organizations.",
    });
  }
});

// =====================================
// GET: ALL ORGANIZATIONS
// =====================================

router.get("/", async (req, res) => {
  try {
    const organizations = await Organization.find()
      .populate("ownerId", "name phone email")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: organizations.length,
      organizations,
    });
  } catch (error) {
    console.error("All Organizations Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch organizations.",
    });
  }
});

// =====================================
// GET: SINGLE ORGANIZATION
// =====================================

router.get("/:organizationId", async (req, res) => {
  try {
    const { organizationId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(organizationId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid organization ID.",
      });
    }

    const organization = await Organization.findById(organizationId)
      .populate("ownerId", "name phone email");

    if (!organization) {
      return res.status(404).json({
        success: false,
        message: "Organization not found.",
      });
    }

    return res.status(200).json({
      success: true,
      organization,
    });
  } catch (error) {
    console.error("Organization Details Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch organization details.",
    });
  }
});

// =====================================
// PATCH: APPROVE ORGANIZATION
// =====================================

router.patch("/:organizationId/approve", async (req, res) => {
  try {
    const { organizationId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(organizationId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid organization ID.",
      });
    }

    const organization = await Organization.findById(organizationId);

    if (!organization) {
      return res.status(404).json({
        success: false,
        message: "Organization not found.",
      });
    }

    if (organization.approvalStatus !== "PENDING") {
      return res.status(400).json({
        success: false,
        message: "Only pending organizations can be approved.",
      });
    }

    organization.approvalStatus = "APPROVED";
    organization.isActive = true;

    await organization.save();

    return res.status(200).json({
      success: true,
      message: "Organization approved successfully.",
      organization,
    });
  } catch (error) {
    console.error("Approve Organization Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to approve organization.",
    });
  }
});

// =====================================
// PATCH: REJECT ORGANIZATION
// =====================================

router.patch("/:organizationId/reject", async (req, res) => {
  try {
    const { organizationId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(organizationId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid organization ID.",
      });
    }

    const organization = await Organization.findById(organizationId);

    if (!organization) {
      return res.status(404).json({
        success: false,
        message: "Organization not found.",
      });
    }

    if (organization.approvalStatus !== "PENDING") {
      return res.status(400).json({
        success: false,
        message: "Only pending organizations can be rejected.",
      });
    }

    organization.approvalStatus = "REJECTED";
    organization.isActive = false;

    await organization.save();

    return res.status(200).json({
      success: true,
      message: "Organization rejected successfully.",
      organization,
    });
  } catch (error) {
    console.error("Reject Organization Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to reject organization.",
    });
  }
});

// =====================================
// PATCH: SUSPEND ORGANIZATION
// =====================================

router.patch("/:organizationId/suspend", async (req, res) => {
  try {
    const { organizationId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(organizationId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid organization ID.",
      });
    }

    const organization = await Organization.findById(organizationId);

    if (!organization) {
      return res.status(404).json({
        success: false,
        message: "Organization not found.",
      });
    }

    if (organization.approvalStatus !== "APPROVED") {
      return res.status(400).json({
        success: false,
        message: "Only approved organizations can be suspended.",
      });
    }

    organization.approvalStatus = "SUSPENDED";
    organization.isActive = false;

    await organization.save();

    return res.status(200).json({
      success: true,
      message: "Organization suspended successfully.",
      organization,
    });
  } catch (error) {
    console.error("Suspend Organization Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to suspend organization.",
    });
  }
});

// =====================================
// PATCH: REACTIVATE ORGANIZATION
// =====================================

router.patch("/:organizationId/reactivate", async (req, res) => {
  try {
    const { organizationId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(organizationId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid organization ID.",
      });
    }

    const organization = await Organization.findById(organizationId);

    if (!organization) {
      return res.status(404).json({
        success: false,
        message: "Organization not found.",
      });
    }

    if (organization.approvalStatus !== "SUSPENDED") {
      return res.status(400).json({
        success: false,
        message: "Only suspended organizations can be reactivated.",
      });
    }

    organization.approvalStatus = "APPROVED";
    organization.isActive = true;

    await organization.save();

    return res.status(200).json({
      success: true,
      message: "Organization reactivated successfully.",
      organization,
    });
  } catch (error) {
    console.error("Reactivate Organization Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to reactivate organization.",
    });
  }
});

module.exports = router;