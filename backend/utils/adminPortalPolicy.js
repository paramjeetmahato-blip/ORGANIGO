"use strict";

const PORTAL_ROLES = Object.freeze({
  "super-admin": "superadmin",
  "operations": "admin",
  "partner": "admin",
  "franchise": "admin"
});

function resolvePortalRole(portal) {
  if (typeof portal !== "string") return null;
  if (!Object.hasOwn(PORTAL_ROLES, portal)) return null;
  return PORTAL_ROLES[portal];
}

function matchesPortal(portal, role) {
  const expected = resolvePortalRole(portal);
  return expected !== null && expected === role;
}

module.exports = {
  resolvePortalRole,
  matchesPortal
};
