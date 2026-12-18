export const services = [["Grocery","grocery"],["Fresh Cut & Salads","fresh-cut"],["Juices & Beverages","salads-juices"],["School Tiffin","school-tiffin"]];
export const money = n => Number(n).toLocaleString("en-IN",{style:"currency",currency:"INR",minimumFractionDigits:0,maximumFractionDigits:2});
export const isCash = order => ["Cash on Delivery","COD"].includes(order.paymentMethod);
export function paymentState(order) {
  if (order.paymentStatus === "Paid") return isCash(order) ? "Collected" : "Paid";
  if (order.status === "Cancelled") return order.paymentStatus === "Expired" ? "Expired" : "Cancelled";
  if (!["Pending","Pending - Cash on Delivery","Pending online"].includes(order.paymentStatus)) return order.paymentStatus || "Unknown";
  return isCash(order) && order.status === "Delivered" ? "Due" : "Pending";
}
