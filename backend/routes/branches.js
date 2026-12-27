const express = require("express");
const mongoose = require("mongoose");

const router = express.Router();

const Branch = require("../models/Branch");

const { protect } = require("../middleware/auth");

const {
  organizationAuth,
  requirePermission,
} = require("../middleware/organizationAuth");

// =====================================
// HELPER: VALIDATE BRANCH DATA
// =====================================

const validateBranchData = (data) => {
  if (data.branchCode !== undefined) {
    if (
      typeof data.branchCode !== "string" ||
      !data.branchCode.trim()
    ) {
      return "Valid branch code is required.";
    }
  }

  if (data.branchName !== undefined) {
    if (
      typeof data.branchName !== "string" ||
      !data.branchName.trim()
    ) {
      return "Valid branch name is required.";
    }
  }

  if (
    data.branchType !== undefined &&
    !["OWN", "FRANCHISE", "PARTNER"].includes(data.branchType)
  ) {
    return "Invalid branch type.";
  }

  if (
    data.deliveryRadiusKm !== undefined &&
    (
      typeof data.deliveryRadiusKm !== "number" ||
      !Number.isFinite(data.deliveryRadiusKm) ||
      data.deliveryRadiusKm < 0
    )
  ) {
    return "Invalid delivery radius.";
  }

  if (data.location !== undefined) {
    if (
      !data.location ||
      typeof data.location !== "object" ||
      Array.isArray(data.location)
    ) {
      return "Invalid location data.";
    }

    const { latitude, longitude } = data.location;

    if (
      latitude !== undefined &&
      latitude !== null &&
      (
        typeof latitude !== "number" ||
        !Number.isFinite(latitude) ||
        latitude < -90 ||
        latitude > 90
      )
    ) {
      return "Invalid latitude.";
    }

    if (
      longitude !== undefined &&
      longitude !== null &&
      (
        typeof longitude !== "number" ||
        !Number.isFinite(longitude) ||
        longitude < -180 ||
        longitude > 180
      )
    ) {
      return "Invalid longitude.";
    }
  }

  return null;
};

// =====================================
// HELPER: ALLOWED BRANCH FIELDS
// =====================================

const getBranchFields = (data) => {
  const allowedFields = [
    "branchCode",
    "branchName",
    "branchType",
    "phone",
    "email",
    "address",
    "location",
    "deliveryRadiusKm",
    "isDefault",
  ];

  const result = {};

  allowedFields.forEach((field) => {
    if (data[field] !== undefined) {
      result[field] = data[field];
    }
  });

  if (result.branchCode) {
    result.branchCode = result.branchCode.trim().toUpperCase();
  }

  if (result.branchName) {
    result.branchName = result.branchName.trim();
  }

  if (result.email) {
    result.email = result.email.trim().toLowerCase();
  }

  return result;
};

// =====================================
// HELPER: CHECK ALL BRANCH ACCESS
// =====================================

const hasAllBranchAccess = (req) => {
  // Platform Super Admin
  if (req.isPlatformAdmin === true) {
    return true;
  }

  // Organization Owner / Employee
  return (
    req.organizationMember &&
    req.organizationMember.accessScope === "ALL_BRANCHES"
  );
};

// =====================================
// POST: CREATE BRANCH
// =====================================

router.post(
  "/:organizationId/branches",
  protect,
  organizationAuth,
  requirePermission("MANAGE_BRANCHES"),
  async (req, res) => {
    try {
      if (!hasAllBranchAccess(req)) {
        return res.status(403).json({
          success: false,
          message:
            "You cannot create branches with selected-branch access.",
        });
      }

      if(req.body.branchType==="PARTNER")return res.status(403).json({message:"Submit through Vendor & Partners."});
      const validationError = validateBranchData(req.body);

      if (validationError) {
        return res.status(400).json({
          success: false,
          message: validationError,
        });
      }

      if (!req.body.branchCode || !req.body.branchName) {
        return res.status(400).json({
          success: false,
          message: "Branch code and branch name are required.",
        });
      }

      const session = await mongoose.startSession();

      let createdBranch;

      try {
        await session.withTransaction(async () => {
          const branchCode = req.body.branchCode
            .trim()
            .toUpperCase();

          const existingBranch = await Branch.findOne({
            organizationId: req.organization._id,
            branchCode,
          }).session(session);

          if (existingBranch) {
            const error = new Error(
              "Branch code already exists."
            );
            error.statusCode = 409;
            throw error;
          }

          const branchCount = await Branch.countDocuments({
            organizationId: req.organization._id,
          }).session(session);

          const branchData = getBranchFields(req.body);

          // First branch automatically becomes default.
          branchData.isDefault =
            branchCount === 0 || branchData.isDefault === true;

          if (branchData.isDefault) {
            await Branch.updateMany(
              {
                organizationId: req.organization._id,
              },
              {
                $set: {
                  isDefault: false,
                },
              },
              {
                session,
              }
            );
          }

          const branches = await Branch.create(
            [
              {
                ...branchData,
                organizationId: req.organization._id,
              },
            ],
            {
              session,
            }
          );

          createdBranch = branches[0];
        });
      } finally {
        await session.endSession();
      }

      return res.status(201).json({
        success: true,
        message: "Branch created successfully.",
        branch: createdBranch,
      });
    } catch (error) {
      console.error("Create Branch Error:", error);

      return res.status(error.statusCode || 500).json({
        success: false,
        message: error.statusCode
          ? error.message
          : "Failed to create branch.",
      });
    }
  }
);

// =====================================
// GET: ALL BRANCHES
// =====================================

router.get(
  "/:organizationId/branches",
  protect,
  organizationAuth,
  requirePermission("MANAGE_BRANCHES"),
  async (req, res) => {
    try {
      const filter = {
        organizationId: req.organization._id,
      };

      // Selected-branch members can only see assigned branches.
      // Super Admin has platform-level access.

      if (
        !req.isPlatformAdmin &&
        req.organizationMember &&
        req.organizationMember.accessScope === "SELECTED_BRANCHES"
      ) {
        filter._id = {
          $in: req.organizationMember.branchIds,
        };
      }

      const branches = await Branch.find(filter).sort({
        isDefault: -1,
        createdAt: 1,
      });

      return res.status(200).json({
        success: true,
        count: branches.length,
        branches,
      });
    } catch (error) {
      console.error("Get Branches Error:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to fetch branches.",
      });
    }
  }
);

// =====================================
// GET: SINGLE BRANCH
// =====================================

router.get(
  "/:organizationId/branches/:branchId",
  protect,
  organizationAuth,
  requirePermission("MANAGE_BRANCHES"),
  async (req, res) => {
    try {
      const branch = await Branch.findOne({
        _id: req.params.branchId,
        organizationId: req.organization._id,
      });

      if (!branch) {
        return res.status(404).json({
          success: false,
          message: "Branch not found.",
        });
      }

      return res.status(200).json({
        success: true,
        branch,
      });
    } catch (error) {
      console.error("Get Single Branch Error:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to fetch branch.",
      });
    }
  }
);

// =====================================
// PUT: UPDATE BRANCH
// =====================================

router.put(
  "/:organizationId/branches/:branchId",
  protect,
  organizationAuth,
  requirePermission("MANAGE_BRANCHES"),
  async (req, res) => {
    try {
      if (!hasAllBranchAccess(req)) {
        return res.status(403).json({
          success: false,
          message: "You do not have permission to update branches.",
        });
      }

      const validationError = validateBranchData(req.body);

      if (validationError) {
        return res.status(400).json({
          success: false,
          message: validationError,
        });
      }

      const updateData = getBranchFields(req.body);

      if (Object.keys(updateData).length === 0) {
        return res.status(400).json({
          success: false,
          message: "No valid fields provided for update.",
        });
      }

      const session = await mongoose.startSession();

      let updatedBranch;

      try {
        await session.withTransaction(async () => {
          const branch = await Branch.findOne({
            _id: req.params.branchId,
            organizationId: req.organization._id,
          }).session(session);

          if (!branch) {
            const error = new Error("Branch not found.");
            error.statusCode = 404;
            throw error;
          }

          // Check duplicate branch code during update.
          if (updateData.branchCode !== undefined) {
            const duplicateBranch = await Branch.findOne({
              organizationId: req.organization._id,
              branchCode: updateData.branchCode,
              _id: { $ne: branch._id },
            }).session(session);

            if (duplicateBranch) {
              const error = new Error(
                "Branch code already exists."
              );
              error.statusCode = 409;
              throw error;
            }
          }

          if (updateData.isDefault === true) {
            await Branch.updateMany(
              {
                organizationId: req.organization._id,
                _id: { $ne: branch._id },
              },
              {
                $set: {
                  isDefault: false,
                },
              },
              {
                session,
              }
            );
          }

          if (updateData.branchCode !== undefined) {
            branch.branchCode = updateData.branchCode;
          }

          if (updateData.branchName !== undefined) {
            branch.branchName = updateData.branchName;
          }

          if (updateData.branchType !== undefined && updateData.branchType !== branch.branchType) {
            throw Object.assign(new Error("Store ownership cannot be changed here."),{statusCode:403});
          }

          if (updateData.phone !== undefined) {
            branch.phone = updateData.phone;
          }

          if (updateData.email !== undefined) {
            branch.email = updateData.email;
          }

          if (updateData.address !== undefined) {
            const existingAddress =
              branch.address?.toObject?.() ||
              branch.address ||
              {};

            branch.address = {
              ...existingAddress,
              ...updateData.address,
            };
          }

          if (updateData.location !== undefined) {
            const existingLocation =
              branch.location?.toObject?.() ||
              branch.location ||
              {};

            branch.location = {
              ...existingLocation,
              ...updateData.location,
            };
          }

          if (updateData.deliveryRadiusKm !== undefined) {
            branch.deliveryRadiusKm =
              updateData.deliveryRadiusKm;
          }

          if (updateData.isDefault !== undefined) {
            branch.isDefault = updateData.isDefault;
          }

          updatedBranch = await branch.save({ session });
        });
      } finally {
        await session.endSession();
      }

      return res.status(200).json({
        success: true,
        message: "Branch updated successfully.",
        branch: updatedBranch,
      });
    } catch (error) {
      console.error("Update Branch Error:", error);

      return res.status(error.statusCode || 500).json({
        success: false,
        message: error.statusCode
          ? error.message
          : "Failed to update branch.",
      });
    }
  }
);

// =====================================
// PATCH: DEACTIVATE BRANCH
// =====================================

router.patch(
  "/:organizationId/branches/:branchId/deactivate",
  protect,
  organizationAuth,
  requirePermission("MANAGE_BRANCHES"),
  async (req, res) => {
    try {
      if (!hasAllBranchAccess(req)) {
        return res.status(403).json({
          success: false,
          message: "You do not have permission to deactivate branches.",
        });
      }

      const branch = await Branch.findOne({
        _id: req.params.branchId,
        organizationId: req.organization._id,
      });

      if (!branch) {
        return res.status(404).json({
          success: false,
          message: "Branch not found.",
        });
      }

      if (!branch.isActive) {
        return res.status(400).json({
          success: false,
          message: "Branch is already inactive.",
        });
      }

      if (branch.isDefault) {
        return res.status(400).json({
          success: false,
          message:
            "Assign another default branch before deactivating this branch.",
        });
      }

      branch.isActive = false;

      await branch.save();

      return res.status(200).json({
        success: true,
        message: "Branch deactivated successfully.",
        branch,
      });
    } catch (error) {
      console.error("Deactivate Branch Error:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to deactivate branch.",
      });
    }
  }
);

module.exports = router;