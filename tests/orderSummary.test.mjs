import test from "node:test";
import assert from "node:assert/strict";
import { summarizeOrders } from "../src/admin/utils/orderSummary.mjs";

test("Dashboard calculations", () => {
  const now = new Date("2026-12-16T19:00:00Z");

  const history = [
    {
      status: "Delivered",
      updatedAt: "2026-12-16T18:45:00Z"
    }
  ];

  const orders = [
    {
      status: "Delivered",
      total: 100,
      createdAt: "2026-12-16T18:45:00Z",
      statusHistory: history
    },
    {
      status: "Delivered",
      total: 200,
      paymentMethod: "Cashfree Sandbox",
      statusHistory: history
    },
    { status: "Cancelled" },
    { status: "Pending" }
  ];

  assert.deepEqual(
    summarizeOrders(orders, now),
    {
      pendingOrders: 1,
      deliveredOrders: 2,
      totalRevenue: 100,
      todayOrders: 1,
      todaySales: 100
    }
  );
});
