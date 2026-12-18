const formatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit"
});

function dateKey(value) {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  const parts = Object.fromEntries(
    formatter.formatToParts(date)
      .map(part => [part.type, part.value])
  );

  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function summarizeOrders(orders, now = new Date()) {
  const today = dateKey(now);

  const result = {
    pendingOrders: 0,
    deliveredOrders: 0,
    totalRevenue: 0,
    todayOrders: 0,
    todaySales: 0
  };

  for (const order of orders) {
    if (dateKey(order.orderDate || order.createdAt) === today) {
      result.todayOrders++;
    }

    if (order.status !== "Delivered") {
      if (order.status !== "Cancelled") {
        result.pendingOrders++;
      }

      continue;
    }

    result.deliveredOrders++;

    if (order.paymentMethod === "Cashfree Sandbox") {
      continue;
    }

    const total = Number(order.total || 0);

    result.totalRevenue += total;

    const history = order.statusHistory || [];

    for (let i = history.length - 1; i >= 0; i--) {
      if (history[i].status !== "Delivered") continue;

      if (dateKey(history[i].updatedAt) === today) {
        result.todaySales += total;
      }

      break;
    }
  }

  return result;
}
