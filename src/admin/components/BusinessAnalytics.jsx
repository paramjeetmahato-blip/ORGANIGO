import { useMemo, useState } from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";

import { paymentState } from "../utils/store";

const COLORS = [
  "#16823b",
  "#ff8a00",
  "#2563eb",
  "#dc2626",
  "#8b5cf6",
  "#64748b",
];

const currency = value =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(value);

const dayKey = date =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);

export default function BusinessAnalytics({
  orders = [],
  loading = false,
  error = "",
  showSales = true,
  showPayments = true,
  showStores = true,
}) {
  const [period, setPeriod] = useState(30);

  const data = useMemo(() => {
    const days = new Map();
    const statuses = new Map();
    const stores = new Map();
    const payments = new Map();

    const now = new Date();

    for (let i = period - 1; i >= 0; i--) {
      const date = new Date(now.getTime() - i * 86400000);
      const key = dayKey(date);

      days.set(key, {
        date: key,
        sales: 0,
        orders: 0,
      });
    }

    let totalSales = 0;
    let totalOrders = 0;

    for (const order of orders) {
      const date = new Date(order.orderDate || order.createdAt);
      const day = Number.isFinite(date.getTime())
        ? days.get(dayKey(date))
        : null;

      const status = String(order.status || "Unknown");

      if (day) {
        day.orders++;
        totalOrders++;

        statuses.set(status,(statuses.get(status)||0)+1);

        if (showPayments) {
          const payment = paymentState(order) || "Unknown";
          payments.set(payment,(payments.get(payment)||0)+1);
        }
      }

      if (!showSales ||
          status !== "Delivered" ||
          !["COD","Cash on Delivery"].includes(order.paymentMethod)) {
        continue;
      }

      const deliveredDates = (order.statusHistory || [])
        .filter(event => event.status === "Delivered")
        .map(event => new Date(event.updatedAt).getTime())
        .filter(Number.isFinite);

      if (!deliveredDates.length) continue;

      const deliveredAt = new Date(Math.max(...deliveredDates));
      if (deliveredAt > now) continue;

      const salesDay = days.get(dayKey(deliveredAt));
      const amount = Number(order.total);

      if (!salesDay || !Number.isFinite(amount) || amount < 0) {
        continue;
      }

      salesDay.sales += amount;
      totalSales += amount;

      if (showStores) {
        const storeId = order.store?.branchId ||
          order.store?.code || "unknown";

        const store = stores.get(storeId) || {
          name: order.store?.name ||
            order.store?.code || "Unspecified store",
          sales: 0
        };

        store.sales += amount;
        stores.set(storeId,store);
      }
    }

    return {
      totalSales,
      totalOrders,
      trend: [...days.values()],
      statuses: [...statuses].map(([name, value]) => ({
        name,
        value,
      })),
      payments: [...payments].map(([name, value]) => ({
        name,
        value,
      })),
      stores: [...stores.values()]
        .sort((a, b) => b.sales - a.sales)
        .slice(0, 10),
    };
  }, [orders, period, showSales, showPayments, showStores]);

  function chart(title, subtitle, content, empty = false) {
    return (
      <section className="ba-card">
        <h3>{title}</h3>
        <p>{subtitle}</p>

        <div className="ba-chart">
          {empty ? (
            <div className="ba-empty">
              No data available for this period
            </div>
          ) : content}
        </div>
      </section>
    );
  }

  function donut(rows) {
    return (
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={rows}
            dataKey="value"
            nameKey="name"
            innerRadius="45%"
            outerRadius="75%"
            paddingAngle={3}
            isAnimationActive={false}
          >
            {rows.map((row, i) => (
              <Cell
                key={row.name}
                fill={COLORS[i % COLORS.length]}
              />
            ))}
          </Pie>
          <Tooltip />
          <Legend />
        </PieChart>
      </ResponsiveContainer>
    );
  }

  return (
    <section className="ba-section">
      <div className="ba-heading">
        <div>
          <span className="st-overline">
            BUSINESS INTELLIGENCE
          </span>
          <h2>Business Analytics</h2>
          <p>
            Performance based on available order records
          </p>
        </div>

        <div className="ba-period">
          {[7, 30, 90].map(days => (
            <button
              key={days}
              type="button"
              aria-pressed={period === days}
              onClick={() => setPeriod(days)}
            >
              {days} days
            </button>
          ))}
        </div>
      </div>

      {error || loading ? (
        <div className="ba-empty" role="status">
          {error
            ? "Analytics unavailable. Refresh orders."
            : "Loading business analytics..."}
        </div>
      ) : (
        <>
          <div className="ba-summary">
            {showSales && <div>
              <span>Delivered COD order value</span>
              <strong>{currency(data.totalSales)}</strong>
            </div>}

            <div>
              <span>Orders in selected period</span>
              <strong>{data.totalOrders}</strong>
            </div>

            <div>
              <span>Reporting period</span>
              <strong>{period} days</strong>
            </div>
          </div>

          <div className="ba-grid">

            {showSales && chart(
              "Sales Trend",
              "Delivered COD order value by delivery date",
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.trend}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false}/>
                  <XAxis dataKey="date" minTickGap={28} tick={{fontSize:10}}/>
                  <YAxis width={58} tick={{fontSize:10}}/>
                  <Tooltip formatter={currency}/>
                  <Area
                    type="monotone"
                    dataKey="sales"
                    name="Delivered value"
                    stroke="#16823b"
                    fill="#d9efdf"
                    strokeWidth={3}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>,
              !data.trend.some(day => day.sales > 0)
            )}

            {chart(
              "Order Status",
              "Distribution of orders",
              donut(data.statuses),
              !data.statuses.length
            )}

            {chart(
              "Daily Orders",
              "Number of orders placed each day",
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.trend}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false}/>
                  <XAxis dataKey="date" minTickGap={28} tick={{fontSize:10}}/>
                  <YAxis allowDecimals={false} width={36}/>
                  <Tooltip/>
                  <Bar
                    dataKey="orders"
                    name="Orders"
                    fill="#16823b"
                    radius={[5,5,0,0]}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>,
              !data.totalOrders
            )}

            {showPayments && chart(
              "Payment Overview",
              "Orders grouped by payment state",
              donut(data.payments),
              !data.payments.length
            )}

            {showSales && showStores && chart(
              "Store Performance",
              "Top stores by delivered order value",
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.stores} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3"/>
                  <XAxis type="number" tick={{fontSize:10}}/>
                  <YAxis type="category" dataKey="name" width={90} tick={{fontSize:10}}/>
                  <Tooltip formatter={currency}/>
                  <Bar
                    dataKey="sales"
                    name="Delivered value"
                    fill="#ff8a00"
                    radius={[0,5,5,0]}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>,
              !data.stores.length
            )}

          </div>
        </>
      )}
    </section>
  );
}
