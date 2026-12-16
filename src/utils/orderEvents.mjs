export function paymentLabel(o) {
  const cash = ["Cash on Delivery", "COD"].includes(o.paymentMethod);
  if (o.refundStatus) return "Refund · " + o.refundStatus;
  if (o.paymentStatus === "Paid") return cash ? "Cash collected" : "Paid";
  if (o.status === "Cancelled" && cash) return "Cancelled";
  if (cash && o.paymentStatus?.startsWith("Pending")) return "Cash due";
  return o.paymentStatus || "Awaiting confirmation";
}

export function changes(previous, orders, role) {
  if (!previous) return [];
  const index = new Map(previous.map(o => [o.orderId, o]));
  return orders.flatMap(o => {
    const old = index.get(o.orderId);
    const events = [];
    if (!old) events.push(role === "Rider" ? "Assigned to you" : "New order");
    else {
      if (old.status !== o.status) events.push(o.status);
      if (old.riderId !== o.riderId) events.push(o.riderId ? "Rider assigned" : "Rider removed");
      if (paymentLabel(old) !== paymentLabel(o)) events.push(paymentLabel(o));
    }
    return events.length ? [o.orderId + " · " + events.join(" · ")] : [];
  });
}
