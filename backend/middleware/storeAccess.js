
const { resolveCityAccess } =
  require("../utils/cityAccessService");

const { resolveBranchType } =
  require("../utils/portalStorePolicy");

require("mongoose");

const Branch = require("../models/Branch");
const Organization = require("../models/Organization");
const OrganizationMember = require("../models/OrganizationMember");

const {
  getEffectivePermissions,
} = require("../config/organizationPermissions");

function accessError(message, status = 403) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function validId(value) {
  return /^[a-fA-F0-9]{24}$/.test(String(value || ""));
}

function hasPermission(member, permission) {
  return getEffectivePermissions(member).includes(permission);
}

async function getAuthorizedStores(
  user,
  permission,
  { allowSuperAdmin = false, session = null } = {}
) {
  if (!user || !validId(user.userId)) {
    throw accessError("Authentication required.", 401);
  }

  const platformAdmin = user.role === "superadmin";

  if (platformAdmin && !allowSuperAdmin) {
    throw accessError("Store management access required.");
  }

  if (!platformAdmin && user.role !== "admin") {
    throw accessError("Staff access required.");
  }

  let memberships = [];

  if (!platformAdmin) {
    memberships = await OrganizationMember.find({
      userId: user.userId,
      status: "ACTIVE",
    })
      .session(session)
      .lean();

    memberships = memberships.filter(member =>
      hasPermission(member, permission)
    );

    if (!memberships.length) return [];
  }

  const organizationFilter = {
    isActive: true,
    approvalStatus: "APPROVED",
  };

  if (!platformAdmin) {
    organizationFilter._id = {
      $in: memberships.map(member => member.organizationId),
    };
  }

  const organizations = await Organization.find(
    organizationFilter
  )
    .select("_id")
    .session(session)
    .lean();

  const activeIds = new Set(
    organizations.map(org => String(org._id))
  );

  if (!activeIds.size) return [];

  const branchFilter = {
    isActive: true,
    organizationId: {
      $in: organizations.map(org => org._id),
    },
  };

  if (!platformAdmin) {
    const scopes = [];

    for (const member of memberships) {
      if (!activeIds.has(String(member.organizationId))) {
        continue;
      }

      if (member.accessScope === "ALL_BRANCHES") {
        scopes.push({
          organizationId: member.organizationId,
        });
      }

      if (
        member.accessScope === "SELECTED_BRANCHES" &&
        member.branchIds?.length
      ) {
        scopes.push({
          organizationId: member.organizationId,
          _id: { $in: member.branchIds },
        });
      }
    }

    if (!scopes.length) return [];

    branchFilter.$or = scopes;

    // CITY_SCOPE_ENFORCEMENT_V1

    const cityAccess = await resolveCityAccess(
      user, session
    );

    if (cityAccess.managed) {
      if (!cityAccess.cityIds.length) return [];

      const branchType = resolveBranchType(user.portal);

      if (branchType !== "OWN") return [];

      branchFilter.cityId = {
        $in: cityAccess.cityIds
      };

      branchFilter.branchType = branchType;
    }

  }

  return Branch.find(branchFilter)
    .select("_id organizationId branchName branchCode branchType managementMode")
    .session(session)
    .lean();
}

async function assertStoreAccess(
  user,
  branchId,
  permission,
  options = {}
) {
  if (!validId(branchId)) {
    throw accessError("Valid store ID required.", 400);
  }

  const stores = await getAuthorizedStores(
    user,
    permission,
    options
  );

  const store = stores.find(
    item => String(item._id) === String(branchId)
  );

  if (!store) {
    throw accessError("You do not have access to this store.");
  }

  return store;
}

function sameStore(order, rider) {
  const store = order?.store;

  if (
    !validId(store?.branchId) ||
    !validId(store?.organizationId) ||
    !validId(rider?.branchId) ||
    !validId(rider?.organizationId)
  ) {
    return false;
  }

  return (
    String(store.branchId) === String(rider.branchId) &&
    String(store.organizationId) ===
      String(rider.organizationId)
  );
}

module.exports = {
  getAuthorizedStores,
  assertStoreAccess,
  sameStore,
  accessError,
};
