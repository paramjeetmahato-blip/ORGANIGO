import {
  canAccessTab,
  hasPermission
} from "./employeePermissions.mjs";

export function workspaceAccess(permissions) {
  const can = tab => canAccessTab(tab,permissions);
  const has = permission => hasPermission(permissions,permission);

  return {
    orders:can("orders"),
    packing:can("packing"),
    inventory:can("inventory"),
    add:can("add"),
    riders:can("riders"),
    sales:can("sales"),
    accounts:can("accounts"),
    payments:can("payments"),

    stockOverview:
      can("inventory") && has("MANAGE_INVENTORY")
  };
}

export function showOperations(mode,permissions) {
  const access = workspaceAccess(permissions);

  if (mode === "SINGLE_PERSON") {
    return Object.values(access).some(Boolean);
  }

  return access.orders &&
    access.sales &&
    access.accounts &&
    access.inventory &&
    access.riders;
}

export function showOperationsDashboard(permissions) {
  const access = workspaceAccess(permissions);

  return access.orders ||
    access.inventory ||
    access.packing ||
    access.riders ||
    access.sales ||
    access.accounts;
}
