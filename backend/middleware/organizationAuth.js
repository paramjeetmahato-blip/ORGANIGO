
const { resolveCityAccess } =
  require("../utils/cityAccessService");

const { matchesBranchPortal } =
  require("../utils/portalStorePolicy");


const mongoose = require("mongoose");

const {getEffectivePermissions,} = require("../config/organizationPermissions");

const Organization = require("../models/Organization");
const OrganizationMember = require("../models/OrganizationMember");
const Branch = require("../models/Branch");

// =====================================
// ORGANIZATION AUTHENTICATION
// =====================================

const organizationAuth = async (req, res, next) => {
  try {
    // General authentication must run before this middleware.
    if (!req.user || !req.user.userId) {
      return res.status(401).json({
        success: false,
        message: "Please login to continue.",
      });
    }

    // Organization ID must come from route parameters.
    const { organizationId, branchId } = req.params;

    if (
      !organizationId ||
      !mongoose.Types.ObjectId.isValid(organizationId)
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid organization ID is required.",
      });
    }

    // Find organization
    const organization = await Organization.findById(organizationId);

    if (!organization) {
      return res.status(404).json({
        success: false,
        message: "Organization not found.",
      });
    }

    // Check organization status
    if (!organization.isActive) {
      return res.status(403).json({
        success: false,
        message: "This organization is inactive.",
      });
    }

    if (organization.approvalStatus !== "APPROVED") {
      return res.status(403).json({
        success: false,
        message: "This organization is not approved yet.",
      });
    }

    // Verify requested branch belongs to this organization
    let branch = null;

    if (branchId) {
      if (!mongoose.Types.ObjectId.isValid(branchId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid branch ID.",
        });
      }

      branch = await Branch.findOne({
        _id: branchId,
        organizationId: organization._id,
      });

      if (!branch) {
        return res.status(404).json({
          success: false,
          message: "Branch not found in this organization.",
        });
      }

      if (!branch.isActive) {
        return res.status(403).json({
          success: false,
          message: "This branch is inactive.",
        });
      }
    }

    // Super Admin has platform-level access
    if (req.user.role === "superadmin") {
      req.organization = organization;
      req.organizationMember = null;
      req.branch = branch;
      req.isPlatformAdmin = true;

      return next();
    }


// CITY_ORGANIZATION_SCOPE_V1

    if (req.user.role === "admin") {
      const cityAccess = await resolveCityAccess(
        req.user
      );

      if (cityAccess.managed) {
        const allowed = Boolean(
          branch &&
          branch.cityId &&
          matchesBranchPortal(
            req.user.portal,
            branch.branchType
          ) &&
          cityAccess.cityIds.some(
            id => String(id) === String(branch.cityId)
          )
        );

        if (!allowed) {
          return res.status(403).json({
            success: false,
            message: "City-scoped branch access required."
          });
        }
      }
    }

    // Find active organization membership
    const membership = await OrganizationMember.findOne({
      organizationId: organization._id,
      userId: req.user.userId,
      status: "ACTIVE",
    });

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "You do not have access to this organization.",
      });
    }

    // Check branch-level access
    if (
      branch &&
      membership.accessScope === "SELECTED_BRANCHES" &&
      !membership.branchIds.some(
        (id) => id.toString() === branch._id.toString()
      )
    ) {
      return res.status(403).json({
        success: false,
        message: "You do not have access to this branch.",
      });
    }

    // Attach verified organization data to request
    req.organization = organization;
    req.organizationMember = membership;
    req.branch = branch;
    req.isPlatformAdmin = false;

    next();

  } catch (error) {
    console.error("Organization Authentication Error:", error);

    return res.status(500).json({
      success: false,
      message: "Organization authentication failed.",
    });
  }
};


// =====================================
// ORGANIZATION PERMISSION CHECK
// =====================================

const requirePermission = (...requiredPermissions) => {
  return (req, res, next) => {
    try {
      if (!req.organization) {
        return res.status(403).json({
          success: false,
          message: "Organization access is required.",
        });
      }

      // Platform Super Admin bypass
      if (req.isPlatformAdmin) {
        return next();
      }

      const membership = req.organizationMember;

      if (!membership || membership.status !== "ACTIVE") {
        return res.status(403).json({
          success: false,
          message: "Active organization membership required.",
        });
      }

      // OWNER permissions follow the central permission policy.

      // Check employee permissions
      // Combine role-based default permissions and custom permissions
      
const userPermissions = getEffectivePermissions(membership);

      const hasPermission = requiredPermissions.some(
        (permission) => userPermissions.includes(permission)
      );

      if (!hasPermission) {
        return res.status(403).json({
          success: false,
          message: "You do not have permission to perform this action.",
        });
      }

      next();

    } catch (error) {
      console.error("Organization Permission Error:", error);

      return res.status(500).json({
        success: false,
        message: "Permission verification failed.",
      });
    }
  };
};


// =====================================
// EXPORTS
// =====================================

module.exports = {
  organizationAuth,
  requirePermission,
};