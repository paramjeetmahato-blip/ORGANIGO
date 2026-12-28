
export function hasPermission(permissions, permission) {
  return Array.isArray(permissions) &&
    permissions.includes(permission);
}

export function canAccessTab(tab, permissions, superAdmin = false) {
  if (superAdmin) return true;

  const has = permission =>
    hasPermission(permissions, permission);

  switch (tab) {
    case "dashboard":
    case "about":
      return true;

    case "vendors": return has("MANAGE_VENDORS")||has("VENDOR_VIEW")||has("VENDOR_CREATE");
    case "push": return has("SEND_PUSH");
    case "support": return has("MANAGE_SUPPORT");
    case "kitchen":
      return has("MANAGE_PRODUCTS") &&
        has("MANAGE_ORDERS");

    case "dispatch":
    case "tracking":
    case "orders":
      return has("VIEW_ORDERS");

    case "inventory":
      return has("VIEW_PRODUCTS") &&
        has("VIEW_INVENTORY");

    case "add":
      return has("MANAGE_PRODUCTS") &&
        has("MANAGE_INVENTORY");

    case "riders":
      return has("MANAGE_DELIVERY");

    case "sales":
      return has("VIEW_REPORTS");

    case "settlements": return has("VIEW_ACCOUNTS")||has("VENDOR_SETTLEMENT_VIEW");
    case "accounts":
      return has("VIEW_ACCOUNTS");

    case "packing":
      return has("VIEW_PACKING");

    case "payments":
      return has("VIEW_ACCOUNTS") &&
        has("VIEW_ORDERS");

    default:
      return false;
  }
}

export function roleLabel(role) {
  return String(role || "Employee")
    .toLowerCase()
    .split("_")
    .map(word =>
      word.charAt(0).toUpperCase() + word.slice(1)
    )
    .join(" ");
}
