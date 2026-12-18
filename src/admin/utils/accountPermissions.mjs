export function canRecordCOD(order,canManageAccounts) {
  return Boolean(
    canManageAccounts &&
    order &&
    order.status === "Delivered" &&
    ["Cash on Delivery","COD"].includes(order.paymentMethod) &&
    ["Pending","Pending - Cash on Delivery"]
      .includes(order.paymentStatus) &&
    order.paidAt == null &&
    order.paymentReference == null
  );
}
