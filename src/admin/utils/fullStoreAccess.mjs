export const FULL_STORE_ACCESS = Object.freeze([
  "VIEW_ORDERS",
  "MANAGE_ORDERS",
  "VIEW_PACKING",
  "MANAGE_PACKING",
  "VIEW_PRODUCTS",
  "MANAGE_PRODUCTS",
  "VIEW_INVENTORY",
  "MANAGE_INVENTORY",
  "VIEW_PURCHASES",
  "MANAGE_PURCHASES",
  "VIEW_SUPPLIERS",
  "MANAGE_SUPPLIERS",
  "VIEW_ACCOUNTS",
  "MANAGE_ACCOUNTS",
  "VIEW_REPORTS",
  "MANAGE_DELIVERY"
]);

export function fullStorePermissions(available) {
  return FULL_STORE_ACCESS.filter(
    permission => available.includes(permission)
  );
}
