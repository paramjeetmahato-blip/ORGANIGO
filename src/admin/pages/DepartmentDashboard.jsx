import { useRequestIdentity } from "../hooks/useRequestIdentity";
import { canRecordCOD } from "../utils/accountPermissions.mjs";
import { useEffect, useState } from "react";
import API from "../../services/api";
import { getToken } from "../../utils/auth";
import Icon from "../components/Icon";
import "../../styles/admin/DepartmentDashboard.css";

const money = value =>
  Number(value || 0).toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
  });

const date = value => value
  ? new Date(value).toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata"
    })
  : "—";

const titles = {
  sales: "Sales Reports",
  accounts: "Accounts & Transactions",
  packing: "Packing Desk"
};

function exportCSV(filename, rows) {
  const csv = rows.map(row => row.map(value => {
    let text = String(value ?? "");

    if (/^[\s]*[=+@-]/.test(text) ||
        /^[\t\r\n]/.test(text)) {
      text = "'" + text;
    }

    return '"' + text.replaceAll('"', '""') + '"';
  }).join(",")).join("\r\n");

  const url = URL.createObjectURL(
    new Blob(["\uFEFF", csv], {
      type: "text/csv;charset=utf-8"
    })
  );

  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Stat({label,value,detail}) {
  return <article className="dept-stat">
    <span>{label}</span>
    <strong>{value}</strong>
    {detail && <small>{detail}</small>}
  </article>;
}

export default function DepartmentDashboard({
  department, store,
  canManagePacking = false,
  canManageAccounts = false
}) {
  const [period,setPeriod] = useState("today");
  const [result,setResult] = useState(null);
  const [refresh,setRefresh] = useState(0);
  const [search,setSearch] = useState("");
  const [filter,setFilter] = useState("All");
  const [packingOrder,setPackingOrder] = useState(null);
  const [packingError,setPackingError] = useState("");
  const [packingSuccess,setPackingSuccess] = useState("");
  const [collectingOrder,setCollectingOrder] = useState(null);
  const [collectionError,setCollectionError] = useState("");
  const [collectionSuccess,setCollectionSuccess] = useState("");

  const branchId = store?._id;

  const requestKey = useRequestIdentity([
    branchId, department, period, refresh
  ]);

  const currentResult =
    result?.key === requestKey ? result : null;

  const data = currentResult?.data ?? null;
  const error = currentResult?.error ?? "";
  const loading = !currentResult;

  useEffect(() => {
    if (!branchId) return;

    const controller = new AbortController();

    const query = department === "sales"
      ? "?period=" + encodeURIComponent(period)
      : "";

    fetch(
      API + "/api/department-reports/" +
      encodeURIComponent(branchId) +
      "/" + department + query,
      {
        signal: controller.signal,
        headers: {
          Authorization: "Bearer " + getToken()
        }
      }
    ).then(async response => {
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "Unable to load department."
        );
      }

      if (!controller.signal.aborted) {
        setResult({
          key: requestKey,
          data: result,
          error: ""
        });
      }
    }).catch(err => {
      if (!controller.signal.aborted) {
        setResult({
          key: requestKey,
          data: null,
          error: err.message || "Unable to load department."
        });
      }
    });

    return () => controller.abort();
  }, [branchId, department, period, requestKey]);

  if (!branchId) {
    return <p>No authorized store selected.</p>;
  }

  const products = data?.products || [];
  const transactions = data?.transactions || [];
  const orders = data?.orders || [];
  const summary = data?.summary || {};

  const visibleTransactions = transactions.filter(row =>
    [row.orderId,row.paymentReference,row.paymentMethod]
      .join(" ")
      .toLowerCase()
      .includes(search.trim().toLowerCase())
  );

  const visibleOrders = orders.filter(row =>
    (filter === "All" || row.status === filter) &&
    String(row.orderId).toLowerCase()
      .includes(search.trim().toLowerCase())
  );

  async function completePacking(orderId) {
    if (
      !canManagePacking ||
      packingOrder ||
      loading ||
      department !== "packing"
    ) return;

    if (!window.confirm(
      "Confirm all products and quantities are packed?"
    )) return;

    setPackingOrder(orderId);
    setPackingError("");
    setPackingSuccess("");

    try {
      const response = await fetch(
        API + "/api/department-reports/" +
        encodeURIComponent(branchId) +
        "/packing/" +
        encodeURIComponent(orderId),
        {
          method: "PATCH",
          headers: {
            Authorization: "Bearer " + getToken()
          }
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "Unable to complete packing."
        );
      }

      setPackingSuccess(
        "Order #" + orderId + " is ready for pickup."
      );

    } catch (error) {
      setPackingError(
        error.message || "Unable to complete packing."
      );
    } finally {
      setRefresh(value => value + 1);
      setPackingOrder(null);
    }
  }

  async function recordCollection(order) {
    if (
      department !== "accounts" ||
      collectingOrder ||
      loading ||
      !canRecordCOD(order,canManageAccounts)
    ) return;

    if (!window.confirm(
      "Confirm receipt of " + money(order.total) +
      " for order #" + order.orderId +
      "? Only confirm if the cash has actually been received."
    )) return;

    setCollectingOrder(order.orderId);
    setCollectionError("");
    setCollectionSuccess("");

    try {
      const response = await fetch(
        API + "/api/orders/" +
        encodeURIComponent(order.orderId) +
        "/collect",
        {
          method: "POST",
          headers: {
            Authorization: "Bearer " + getToken()
          }
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "Unable to record collection."
        );
      }

      setCollectionSuccess(
        "Cash recorded for #" + order.orderId +
        ". Receipt: " + result.receipt
      );

    } catch (error) {
      setCollectionError(
        error.message || "Unable to record collection."
      );
    } finally {
      setRefresh(value => value + 1);
      setCollectingOrder(null);
    }
  }

  function download() {
    if (!data || loading || error) return;

    if (department === "sales") {
      exportCSV("organigo-sales-" + period + ".csv", [
        ["Store",store.branchName],
        ["Period",period],
        ["From (IST)",date(data.from)],
        ["To (IST)",date(data.to)],
        ["Delivered COD orders",summary.deliveredOrders],
        ["Gross delivered order value",summary.grossOrderValue],
        [],
        ["Product","Unit","Quantity","Sales value"],
        ...products.map(row => [
          row._id?.name,
          row._id?.unit,
          row.quantity,
          row.salesValue
        ])
      ]);
    }

    if (department === "accounts") {
      exportCSV("organigo-transactions.csv", [
        ["Order","Date (IST)","Method","Amount","Payment status","Receipt","Paid at (IST)"],
        ...visibleTransactions.map(row => [
          row.orderId,date(row.createdAt),
          row.paymentMethod,row.total,
          row.paymentStatus,row.paymentReference,
          date(row.paidAt)
        ])
      ]);
    }
  }

  return <section className="dept-page">
    <header className="dept-header">
      <div>
        <small>ORGANIGO / DEPARTMENT WORKSPACE</small>
        <h1>{titles[department]}</h1>
        <p>{store.branchName} · {store.branchCode}</p>
      </div>

      <div className="dept-actions">
        <button className="st-btn"
          disabled={loading}
          onClick={() => setRefresh(n => n + 1)}>
          <Icon name="refresh"/> Refresh
        </button>

        {department !== "packing" &&
          <button className="st-primary"
            disabled={!data || loading || !!error}
            onClick={download}>
            <Icon name="download"/> Export CSV
          </button>}
      </div>
    </header>

    {department === "sales" &&
      <div className="dept-tabs">
        {[
          ["today","Today"],
          ["week","This week"],
          ["month","This month"]
        ].map(([value,label]) =>
          <button key={value}
            aria-pressed={period === value}
            onClick={() => setPeriod(value)}>
            {label}
          </button>
        )}
      </div>}

    {department === "accounts" && collectionError &&
      <div className="dept-packing-error" role="alert">
        {collectionError}
      </div>}

    {department === "accounts" && collectionSuccess &&
      <div className="dept-packing-success" role="status">
        {collectionSuccess}
      </div>}

    {loading ? <div className="dept-panel" role="status">
      Loading department data...
    </div> : error ? <div className="dept-panel" role="alert">
      <p>{error}</p>
      <button className="st-btn"
        onClick={() => setRefresh(n => n + 1)}>
        Try again
      </button>
    </div> : data && <>

      {department === "sales" && <>
        <div className="dept-stats">
          <Stat label="Gross delivered order value"
            value={money(summary.grossOrderValue)}
            detail="Delivered COD orders only"/>
          <Stat label="Delivered orders"
            value={summary.deliveredOrders || 0}/>
          <Stat label="Average order value"
            value={money(summary.deliveredOrders
              ? summary.grossOrderValue /
                summary.deliveredOrders
              : 0)}/>
        </div>

        <p className="dept-note">
          {date(data.from)} — {date(data.to)} IST.
          Test payments excluded. Gross order value
          is not net profit or cash collected.
        </p>

        <article className="dept-panel">
          <h2>Top selling products</h2>
          <p>Top 20 products ranked by sales value.</p>

          {!products.length ? <p>No sales in this period.</p> :
            <div className="dept-scroll">
              <table>
                <thead><tr>
                  <th>Product</th>
                  <th>Unit</th>
                  <th>Quantity sold</th>
                  <th>Sales value</th>
                </tr></thead>
                <tbody>{products.map((row,index) =>
                  <tr key={index}>
                    <td>{row._id?.name}</td>
                    <td>{row._id?.unit || "—"}</td>
                    <td>{row.quantity}</td>
                    <td>{money(row.salesValue)}</td>
                  </tr>
                )}</tbody>
              </table>
            </div>}
        </article>
      </>}

      {department === "accounts" && <>
        <div className="dept-stats">
          <Stat label="COD collected"
            value={money(summary.collected)}
            detail="All-time recorded COD receipts"/>
          <Stat label="COD outstanding"
            value={money(summary.due)}
            detail="Delivered but unpaid COD orders"/>
          <Stat label="Recent transactions"
            value={transactions.length}
            detail="Latest 200 records maximum"/>
        </div>

        <article className="dept-panel">
          <h2>Transaction history</h2>

          <input type="search"
            className="dept-search"
            aria-label="Search transactions"
            placeholder="Search order, method or receipt"
            value={search}
            onChange={e => setSearch(e.target.value)}/>

          <p className="dept-note">
            {canManageAccounts
              ? "Record COD collection only after receiving the actual cash."
              : "Read-only financial records."}
            {" "}Cashfree Sandbox entries are test payments.
          </p>

          {!visibleTransactions.length ?
            <p>No matching transactions.</p> :
            <div className="dept-scroll">
              <table>
                <thead><tr>
                  <th>Order</th>
                  <th>Method</th>
                  <th>Amount</th>
                  <th>Payment status</th>
                  <th>Receipt</th>
                  {canManageAccounts && <th>Action</th>}
                </tr></thead>
                <tbody>{visibleTransactions.map(row =>
                  <tr key={row.orderId}>
                    <td>
                      <strong>{row.orderId}</strong>
                      <small>{date(row.createdAt)}</small>
                    </td>
                    <td>{row.paymentMethod}</td>
                    <td>{money(row.total)}</td>
                    <td>{row.paymentStatus}</td>
                    <td>
                      {row.paymentReference || "—"}
                      {row.paidAt &&
                        <small>{date(row.paidAt)}</small>}
                    </td>
                    {canManageAccounts && <td>
                      {canRecordCOD(row,canManageAccounts) ?
                        <button
                          type="button"
                          className="dept-collect-button"
                          disabled={!!collectingOrder || loading}
                          onClick={() => recordCollection(row)}
                        >
                          {collectingOrder === row.orderId
                            ? "Recording..."
                            : "Record COD Collection"}
                        </button>
                        : <span>—</span>}
                    </td>}
                  </tr>
                )}</tbody>
              </table>
            </div>}
        </article>
      </>}

      {department === "packing" && <>
        <div className="dept-stats">
          <Stat label="Pending packing"
            value={orders.filter(o =>
              o.status === "Confirmed").length}/>
          <Stat label="Ready for pickup"
            value={orders.filter(o =>
              o.status === "Packed").length}/>
          <Stat label="Loaded queue"
            value={orders.length}
            detail="Maximum 200 orders"/>
        </div>

        <div className="dept-tabs">
          {["All","Confirmed","Packed"].map(value =>
            <button key={value}
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}>
              {value === "Confirmed" ? "To pack" :
                value === "Packed" ? "Ready for pickup" :
                "All orders"}
            </button>
          )}
        </div>

        <input type="search"
          className="dept-search"
          aria-label="Search packing orders"
          placeholder="Search order ID"
          value={search}
          onChange={e => setSearch(e.target.value)}/>

        <p className="dept-note">
          {canManagePacking
            ? "Verify all products and quantities before completing packing."
            : "Read-only packing access."}
        </p>

        {packingError &&
          <div className="dept-packing-error" role="alert">
            {packingError}
          </div>}

        {packingSuccess &&
          <div className="dept-packing-success" role="status">
            {packingSuccess}
          </div>}

        <div className="dept-packing-grid">
          {visibleOrders.map(order =>
            <article className="dept-panel"
              key={order.orderId}>
              <div className="dept-order-heading">
                <h3>#{order.orderId}</h3>
                <span>{order.status}</span>
              </div>

              <small>{date(order.orderDate ||
                order.createdAt)}</small>

              <div className="dept-items">
                {(order.items || []).map((item,index) =>
                  <div key={index}>
                    <div>
                      <strong>{item.name}</strong>
                      <small>{item.unit}
                        {item.sku && " · " + item.sku}
                      </small>
                    </div>
                    <b>× {item.quantity}</b>
                  </div>
                )}
              </div>

              {order.status === "Confirmed" &&
                canManagePacking && (
                  <button
                    type="button"
                    className="dept-pack-button"
                    disabled={!!packingOrder || loading}
                    onClick={() =>
                      completePacking(order.orderId)
                    }
                  >
                    {packingOrder === order.orderId
                      ? "Updating order..."
                      : "Mark as Packed"}
                  </button>
                )}

              {order.status === "Packed" && (
                <div className="dept-packed-label">
                  Ready for rider pickup
                </div>
              )}
            </article>
          )}

          {!visibleOrders.length &&
            <p>No orders in this queue.</p>}
        </div>
      </>}
    </>}
  </section>;
}
