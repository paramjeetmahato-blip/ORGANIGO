const packingPermissions = [
  "VIEW_PACKING",
  "MANAGE_PACKING"
];

export function rolePermissionOptions(role,available) {
  return role === "PACKING_STAFF"
    ? available.filter(p => packingPermissions.includes(p))
    : available;
}

export function editablePermissions(role,permissions,available) {
  const allowed = rolePermissionOptions(role,available);

  return [...new Set(permissions)]
    .filter(permission => allowed.includes(permission));
}
