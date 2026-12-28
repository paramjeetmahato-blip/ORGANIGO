// =====================================
// ORGANIZATION ROLE PERMISSIONS
// =====================================

const ROLE_PERMISSIONS = {
  // OWNER: Full organization access
  OWNER: [
    "VIEW_PACKING",
    "MANAGE_PACKING",
    "MANAGE_ORGANIZATION",
    "MANAGE_BRANCHES",
    "MANAGE_EMPLOYEES",
    "VIEW_ORDERS",
    "MANAGE_ORDERS",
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
    "MANAGE_DELIVERY",
  ],

  // GENERAL MANAGER
  GENERAL_MANAGER: [
    "VIEW_PACKING",
    "MANAGE_PACKING",
    "MANAGE_BRANCHES",
    "MANAGE_EMPLOYEES",
    "VIEW_ORDERS",
    "MANAGE_ORDERS",
    "VIEW_PRODUCTS",
    "MANAGE_PRODUCTS",
    "VIEW_INVENTORY",
    "MANAGE_INVENTORY",
    "VIEW_PURCHASES",
    "MANAGE_PURCHASES",
    "VIEW_SUPPLIERS",
    "MANAGE_SUPPLIERS",
    "VIEW_ACCOUNTS",
    "VIEW_REPORTS",
    "MANAGE_DELIVERY",
  ],

  // STORE MANAGER
  STORE_MANAGER: [
    "MANAGE_VENDORS",
    "VIEW_PACKING",
    "MANAGE_PACKING",
    "VIEW_ORDERS",
    "MANAGE_ORDERS",
    "VIEW_PRODUCTS",
    "MANAGE_PRODUCTS",
    "VIEW_INVENTORY",
    "MANAGE_INVENTORY",
    "VIEW_PURCHASES",
    "MANAGE_PURCHASES",
    "VIEW_SUPPLIERS",
    "MANAGE_DELIVERY",
    "VIEW_REPORTS",
  ],

  // ORDER MANAGER
  ORDER_MANAGER: [
    "VIEW_PACKING",
    "MANAGE_PACKING",
    "VIEW_ORDERS",
    "MANAGE_ORDERS",
    "VIEW_PRODUCTS",
  ],

  // INVENTORY MANAGER
  INVENTORY_MANAGER: [
    "VIEW_PRODUCTS",
    "MANAGE_PRODUCTS",
    "VIEW_INVENTORY",
    "MANAGE_INVENTORY",
    "VIEW_PURCHASES",
    "MANAGE_PURCHASES",
    "VIEW_SUPPLIERS",
    "MANAGE_SUPPLIERS",
  ],

  // PRODUCT MANAGER
  PRODUCT_MANAGER: [
    "VIEW_PRODUCTS",
    "MANAGE_PRODUCTS",
    "VIEW_INVENTORY",
  ],

  // SALES MANAGER
  SALES_MANAGER: [
    "VIEW_REPORTS",
  ],

  // PACKING STAFF
  PACKING_STAFF: [
    "VIEW_PACKING",
    "MANAGE_PACKING",
  ],

  // DELIVERY MANAGER
  DELIVERY_MANAGER: [
    "VIEW_ORDERS",
    "MANAGE_DELIVERY",
  ],

  // CUSTOM ROLE
  CUSTOM: [],

  // ACCOUNTANT
  ACCOUNTANT: [
    "VIEW_ACCOUNTS",
    "MANAGE_ACCOUNTS",
    "VIEW_PURCHASES",
    "VIEW_SUPPLIERS",
    "VIEW_REPORTS",
  ],

  // CUSTOMER SUPPORT
  CUSTOMER_SUPPORT: [
    "MANAGE_SUPPORT",
    "VIEW_ORDERS",
    "VIEW_PRODUCTS",
  ],

  // DELIVERY RIDER
  DELIVERY_RIDER: [
    "VIEW_ORDERS",
    "MANAGE_DELIVERY",
  ],
};


// =====================================
// GET DEFAULT PERMISSIONS
// =====================================

const getDefaultPermissions = (role) => {
  return ROLE_PERMISSIONS[role]
    ? [...ROLE_PERMISSIONS[role]]
    : [];
};


// =====================================
// CHECK ROLE
// =====================================

const isValidOrganizationRole = (role) => {
  return Object.prototype.hasOwnProperty.call(
    ROLE_PERMISSIONS,
    role
  );
};


// =====================================
// EXPORTS
// =====================================

const VENDOR_PERMISSIONS = ["VENDOR_VIEW","VENDOR_CREATE","VENDOR_UPDATE","VENDOR_DOCUMENT_VERIFY","VENDOR_REJECT","VENDOR_SUSPEND","VENDOR_REACTIVATE","VENDOR_COMMISSION_MANAGE","VENDOR_SETTLEMENT_VIEW","VENDOR_SETTLEMENT_APPROVE"];
const ALL_PERMISSIONS = Object.freeze([
  "SEND_PUSH",
  ...VENDOR_PERMISSIONS,
  ...new Set(Object.values(ROLE_PERMISSIONS).flat()),
]);

const getEffectivePermissions = (member) => {
  if (!member || member.status !== "ACTIVE") {
    return [];
  }

  if (!isValidOrganizationRole(member.role)) {
    return [];
  }

  if (member.role === "OWNER") {
    return ALL_PERMISSIONS.filter(p=>p!=="SEND_PUSH"&&!p.startsWith("VENDOR_"));
  }

  const customPermissions = Array.isArray(member.permissions)
    ? member.permissions
    : [];

  const permissions =
    member.permissionMode === "CUSTOM" || member.role === "CUSTOM"
      ? customPermissions
      : [
          ...getDefaultPermissions(member.role),
          ...customPermissions,
        ];

  const allowedPermissions =
    member.role === "PACKING_STAFF"
      ? getDefaultPermissions("PACKING_STAFF")
      : ALL_PERMISSIONS;

  return [...new Set(permissions)].filter(
    permission => allowedPermissions.includes(permission)
  );
};

module.exports = {
  VENDOR_PERMISSIONS,
  ROLE_PERMISSIONS,
  ALL_PERMISSIONS,
  getDefaultPermissions,
  getEffectivePermissions,
  isValidOrganizationRole,
};