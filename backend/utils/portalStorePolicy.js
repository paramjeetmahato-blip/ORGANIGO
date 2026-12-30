
"use strict";

const PORTAL_BRANCH_TYPES = Object.freeze({
  operations: "OWN",
  franchise: "FRANCHISE",
  partner: "PARTNER"
});

function resolveBranchType(portal) {
  if (typeof portal !== "string") return null;

  return Object.hasOwn(PORTAL_BRANCH_TYPES, portal)
    ? PORTAL_BRANCH_TYPES[portal]
    : null;
}

function matchesBranchPortal(portal, branchType) {
  const expected = resolveBranchType(portal);

  return expected !== null && expected === branchType;
}

function matchesActiveCityMembership(membership, city, userId) {
  return Boolean(
    membership &&
    city &&
    userId &&
    membership.userId &&
    membership.cityId &&
    city._id &&
    membership.role === "OPERATIONS_MANAGER" &&
    membership.status === "ACTIVE" &&
    city.status === "ACTIVE" &&
    String(membership.userId) === String(userId) &&
    String(membership.cityId) === String(city._id)
  );
}

module.exports = {
  resolveBranchType,
  matchesBranchPortal,
  matchesActiveCityMembership
};
