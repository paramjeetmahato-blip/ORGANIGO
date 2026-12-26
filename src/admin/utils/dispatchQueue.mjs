export const stages = [
  ["","Open orders","orders"],
  ["Order Placed","New orders","clock"],
  ["Confirmed","To pack","packing"],
  ["Packed","Ready for pickup","inventory"],
  ["Out for Delivery","On the way","delivery"]
];

export function dispatchRows(orders,store) {
  if(!store?._id || !store.organizationId) return [];
  return orders.filter(o=>o.store?.branchId && o.store.organizationId &&
    String(o.store.branchId)===String(store._id) &&
    String(o.store.organizationId)===String(store.organizationId) &&
    stages.some(([key])=>key && key===o.status))
    .sort((a,b)=>new Date(a.orderDate||a.createdAt)-new Date(b.orderDate||b.createdAt));
}
