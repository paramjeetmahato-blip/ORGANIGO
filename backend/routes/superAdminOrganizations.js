const express = require("express");
const mongoose = require("mongoose");

const router = express.Router();

const Organization = require("../models/Organization");
const { protect, authorize } = require("../middleware/auth");

// =====================================
// SUPER ADMIN SECURITY
// =====================================

router.use(protect, authorize("superadmin"));
router.use("/company/setup", require("./companySetup"));
router.use("/company/compliance", require("./companyCompliance"));
router.use("/company/ownership", require("./companyOwnership"));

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

const {
  updateOrganizationStatus
} = require("../utils/organizationStatusService");

const {
  recordSecurityEvent
} = require("../utils/securityAuditService");

// ATOMIC_ORGANIZATION_APPROVAL_V1

for (const action of [
  "approve",
  "reject",
  "suspend",
  "reactivate"
]) {
  router.patch(
    "/:organizationId/" + action,
    async (req, res) => {
      res.set("Cache-Control", "no-store");

      try {
        const result = await updateOrganizationStatus(
          req.params.organizationId,
          action
        );

        if (!result.success) {
          return res.status(result.status).json({
            success: false,
            message: result.message
          });
        }

        const auditRecorded = await recordSecurityEvent({
          actorId: req.user.userId,
          actorRole: "superadmin",
          event: result.transition.event,
          outcome: "SUCCESS",
          severity: result.transition.severity,
          reasonCode: "USER_REQUEST",
          targetId: result.organization._id
      }, req);

        return res.status(200).json({
          success: true,
          message: "Organization status updated successfully.",
          organization: result.organization,
          auditRecorded
        });

      } catch {
        console.error("Organization status update failed.");

        return res.status(500).json({
          success: false,
          message: "Unable to confirm organization update. Refresh before retrying."
        });
      }
    }
  );
}


// ORGANIZATION_PROFILE_UPDATE_V1

const {
  updateOrganizationProfile
} = require("../utils/organizationProfileService");

router.patch(
  "/:organizationId/profile",
  async (req, res) => {
    res.set("Cache-Control", "no-store");

    try {
      const result = await updateOrganizationProfile(
        req.params.organizationId,
        req.body
      );

      if (!result.success) {
        return res.status(result.status).json({
          success: false,
          message: result.message
        });
      }

      const auditRecorded = await recordSecurityEvent({
        actorId: req.user.userId,
        actorRole: "superadmin",
        event: "ORGANIZATION_PROFILE_UPDATED",
        outcome: "SUCCESS",
        severity: "INFO",
        reasonCode: "SETTINGS_UPDATED",
        targetId: result.organization._id,
        req
      });

      return res.status(200).json({
        success: true,
        message: "Organization profile updated successfully.",
        organization: result.organization,
        auditRecorded
      });

    } catch {
      console.error("Organization profile update failed.");

      return res.status(500).json({
        success: false,
        message: "Unable to confirm profile update. Refresh before retrying."
      });
    }
  }
);

module.exports = router;