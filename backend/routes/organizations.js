const express = require("express");
const mongoose = require("mongoose");
const crypto = require("crypto");

const router = express.Router();

const Organization = require("../models/Organization");
const OrganizationMember = require("../models/OrganizationMember");

const { protect } = require("../middleware/auth");

const {
  getDefaultPermissions,
} = require("../config/organizationPermissions");

// =====================================
// GENERATE UNIQUE ORGANIZATION CODE
// =====================================

const generateOrganizationCode = () => {
  return `ORG-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
};


// =====================================
// REGISTER NEW ORGANIZATION
// POST /api/organizations/register
// =====================================

router.post("/register", protect, async (req, res) => {
  const session = await mongoose.startSession();

  try {
    const {
      businessName,
      legalName,
      businessType,
      contactPhone,
      contactEmail,
      platformType,
    } = req.body;

    // Validate business name
    if (
      !businessName ||
      typeof businessName !== "string" ||
      !businessName.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Business name is required.",
      });
    }

    // Validate business type
    const allowedBusinessTypes = [
      "GROCERY",
      "SUPERMARKET",
      "MALL",
      "FRUIT_VEGETABLE",
      "DAIRY",
      "BAKERY",
      "RESTAURANT",
      "OTHER",
    ];

    const selectedBusinessType = businessType || "GROCERY";

    if (!allowedBusinessTypes.includes(selectedBusinessType)) {
      return res.status(400).json({
        success: false,
        message: "Invalid business type.",
      });
    }

    // Validate platform type
    const allowedPlatformTypes = [
      "SAAS",
      "MARKETPLACE",
      "HYBRID",
    ];

    const selectedPlatformType = platformType || "HYBRID";

    if (!allowedPlatformTypes.includes(selectedPlatformType)) {
      return res.status(400).json({
        success: false,
        message: "Invalid platform type.",
      });
    }

    // Only authenticated normal users can register businesses.
    // Platform Super Admin cannot register an organization here.
    if (req.user.role === "superadmin" || req.user.role === "rider") {
      return res.status(403).json({
        success: false,
        message: "You are not allowed to register an organization.",
      });
    }

    // Verify user ID
    if (!mongoose.Types.ObjectId.isValid(req.user.userId)) {
      return res.status(401).json({
        success: false,
        message: "Invalid user session.",
      });
    }

    // Prepare organization code
    let organizationCode = generateOrganizationCode();

    // Check code collision
    while (await Organization.findOne({ organizationCode }).session(session)) {
      organizationCode = generateOrganizationCode();
    }

    let createdOrganization;
    let createdMembership;

    // Start transaction
    await session.withTransaction(async () => {

      // =====================================
      // CREATE ORGANIZATION
      // =====================================

      const organizations = await Organization.create(
        [
          {
            organizationCode,
            businessName: businessName.trim(),
            legalName:
              typeof legalName === "string"
                ? legalName.trim()
                : "",

            businessType: selectedBusinessType,

            ownerId: req.user.userId,

            contactPhone:
              typeof contactPhone === "string"
                ? contactPhone.trim()
                : req.user.phone || "",

            contactEmail:
              typeof contactEmail === "string"
                ? contactEmail.trim().toLowerCase()
                : "",

            platformType: selectedPlatformType,

            marketplaceEnabled: false,
            onlineStoreEnabled: true,

            approvalStatus: "PENDING",
            isActive: true,
          },
        ],
        { session }
      );

      createdOrganization = organizations[0];


      // =====================================
      // CREATE OWNER MEMBERSHIP
      // =====================================

      const memberships = await OrganizationMember.create(
        [
          {
            organizationId: createdOrganization._id,
            userId: req.user.userId,

            role: "OWNER",

            accessScope: "ALL_BRANCHES",
            branchIds: [],

            permissions: getDefaultPermissions("OWNER"),

            status: "ACTIVE",

            invitedBy: null,
            joinedAt: new Date(),
          },
        ],
        { session }
      );

      createdMembership = memberships[0];
    });


    // =====================================
    // SUCCESS RESPONSE
    // =====================================

    return res.status(201).json({
      success: true,
      message:
        "Organization registered successfully. Waiting for approval.",

      organization: {
        _id: createdOrganization._id,
        organizationCode: createdOrganization.organizationCode,
        businessName: createdOrganization.businessName,
        businessType: createdOrganization.businessType,
        platformType: createdOrganization.platformType,
        approvalStatus: createdOrganization.approvalStatus,
        marketplaceEnabled: createdOrganization.marketplaceEnabled,
        onlineStoreEnabled: createdOrganization.onlineStoreEnabled,
      },

      membership: {
        _id: createdMembership._id,
        role: createdMembership.role,
        status: createdMembership.status,
        permissions: createdMembership.permissions,
      },
    });

  } catch (error) {
    console.error("Organization Registration Error:", error);

    return res.status(500).json({
      success: false,
      message: "Organization registration failed.",
    });

  } finally {
    await session.endSession();
  }
});


module.exports = router;