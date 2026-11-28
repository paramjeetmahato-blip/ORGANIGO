// =====================================
// ORGANIZATION ROLE PERMISSIONS
// =====================================

const ROLE_PERMISSIONS = {
  // OWNER: Full organization access
  OWNER: [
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

module.exports = {
  ROLE_PERMISSIONS,
  getDefaultPermissions,
  isValidOrganizationRole,
};