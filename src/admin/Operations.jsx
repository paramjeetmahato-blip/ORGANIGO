import Icon from "./components/Icon";
import "../styles/admin/storeDesk.css";
import {useEffect,useState,lazy,Suspense} from "react";
import {money,paymentState} from "./utils/store";
import {summarizeOrders} from "./utils/orderSummary.mjs";
import {workspaceAccess} from "./utils/workspaceAccess.mjs";
import {managementModeLabel} from "./utils/storeManagement.mjs";
import API from "../services/api";
import {getToken} from "../utils/auth";
import "../styles/admin/operations.css";

const BusinessAnalytics = lazy(
  () => import("./components/BusinessAnalytics")
);

const stages = [
  "Order Placed",
  "Confirmed",
  "Packed",
  "Out for Delivery"
];

const labels = [
  "New orders",
  "To pack",
  "Ready for pickup",
  "On the way"
];

const modules = [
  ["orders","Manage Orders","Review and process customer orders."],
  ["packing","Packing Desk","Prepare orders for dispatch."],
  ["inventory","Products & Stock","Manage your store catalogue and inventory."],
  ["add","Add Product","Create a new product listing."],
  ["riders","Delivery Management","Manage your delivery team."],
  ["accounts","Accounts & COD","Review collections and financial records."],
  ["sales","Sales Reports","Review store performance."],
  ["payments","Payment History","Review order payment records."]
];


// V1481_ADMIN_DELIVERY_MONITOR
function DeliveryMonitor({ orders, loading, error }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(
      () => setNow(Date.now()), 1000
    );
    return () => window.clearInterval(timer);
  }, []);

  const rows = orders
    .filter(order => order.status === "Out for Delivery")
    .map(order => {
      const point = order.riderLocation;
      const timestamp = point?.updatedAt
        ? new Date(point.updatedAt).getTime()
        : NaN;

      const valid =
        Boolean(order.riderId) &&
        Number.isFinite(point?.latitude) &&
        Number.isFinite(point?.longitude) &&
        Math.abs(point.latitude) <= 90 &&
        Math.abs(point.longitude) <= 180 &&
        Number.isFinite(timestamp) &&
        timestamp <= now + 10000;

      const age = valid
        ? Math.max(0, Math.floor((now - timestamp) / 1000))
        : Infinity;

      const status = age <= 45
        ? "live"
        : age <= 120
          ? "delayed"
          : "unavailable";

      return { order, point, age, status };
    });

  const counts = [
    ["Active deliveries", rows.length],
    ["Live GPS", rows.filter(r => r.status === "live").length],
    ["Delayed", rows.filter(r => r.status === "delayed").length],
    ["Unavailable", rows.filter(r => r.status === "unavailable").length]
  ];

  return (
    <section className="ops-delivery-monitor">
      <div className="ops-monitor-heading">
        <div>
          <h2>Live Delivery Monitor</h2>
          <small>Current store · Active deliveries</small>
        </div>
        <Icon name="delivery"/>
      </div>

      {error || loading ? (
        <p role="status">
          {error || "Refreshing delivery information..."}
        </p>
      ) : (
        <>
          <div className="ops-monitor-stats">
            {counts.map(([label, count]) => (
              <div key={label}>
                <small>{label}</small>
                <strong>{count}</strong>
              </div>
            ))}
          </div>

          {!rows.length && (
            <p>No active deliveries in this store.</p>
          )}

          <div className="ops-monitor-list">
            {rows.map(({order, point, age, status}) => (
              <div className="ops-monitor-row" key={order.orderId}>
                <div>
                  <strong>#{order.orderId}</strong>
                  <small>{order.riderName || "Rider unavailable"}</small>
                  <small>
                    {Number.isFinite(age)
                      ? "Last received " + age + "s ago"
                      : "Waiting for GPS update"}
                  </small>
                </div>

                <span className={"ops-gps-status " + status}>
                  {status === "live"
                    ? "Live GPS"
                    : status === "delayed"
                      ? "GPS delayed"
                      : "Unavailable"}
                </span>

                {status !== "unavailable" && (
                  <a
                    href={"https://www.google.com/maps/search/?api=1&query=" +
                      encodeURIComponent(point.latitude + "," + point.longitude)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {status === "live"
                      ? "View location"
                      : "Last location"}
                  </a>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

export default function Operations({
  orders = [],
  stores = [],
  partner,
  franchise,
  onChangeTab,
  loading,
  error,
  refresh,
  permissions = []
}) {
  const store = stores[0];
  const id = store?._id;
  const access = workspaceAccess(permissions);
  const stockAllowed = access.stockOverview;

  const [stockResult,setStockResult] = useState(null);
  const [tick,reload] = useState(0);
  const [stage,filter] = useState("");

  const stockKey = id + ":" + tick;

  const currentStock =
    stockAllowed && stockResult?.key === stockKey
      ? stockResult
      : null;

  const info = currentStock?.data;
  const failed = currentStock?.error;

  useEffect(()=>{
    if (!id || !stockAllowed) return;

    const controller = new AbortController();

    fetch(
      API + "/api/commerce/" +
      encodeURIComponent(id) + "/rates/overview",
      {
        signal:controller.signal,
        headers:{
          Authorization:"Bearer " + getToken()
        }
      }
    ).then(async response=>{
      if (!response.ok) throw Error();

      const data = await response.json();

      if (!controller.signal.aborted) {
        setStockResult({
          key:stockKey,
          data
        });
      }
    }).catch(()=>{
      if (!controller.signal.aborted) {
        setStockResult({
          key:stockKey,
          error:true
        });
      }
    });

    return ()=>controller.abort();
  },[id,stockKey,stockAllowed]);

  if (!store) {
    return <p role="status">
      Ask your Super Admin to assign an active store.
    </p>;
  }

  const visibleOrders = access.orders ? orders : [];

  const open = visibleOrders.filter(
    order => stages.includes(order.status)
  );

  const queue = open.filter(
    order => !stage || order.status === stage
  ).sort(
    (a,b)=>new Date(a.orderDate||a.createdAt) -
      new Date(b.orderDate||b.createdAt)
  );

  const {todayOrders,todaySales} =
    summarizeOrders(visibleOrders);

  const sum = state => money(
    visibleOrders.filter(
      order => paymentState(order) === state
    ).reduce(
      (total,order)=>total+Number(order.total||0),0
    )
  );

  const stats = [];

  if (access.orders) {
    stats.push(
      ["Orders today",todayOrders,"orders"],
      ["New orders",open.filter(
        order=>order.status==="Order Placed"
      ).length,"orders"],
      ["Ready for pickup",open.filter(
        order=>order.status==="Packed"
      ).length,"orders"]
    );
  }

  if (access.orders && access.packing) {
    stats.push([
      "Pending packing",
      open.filter(
        order=>order.status==="Confirmed"
      ).length,
      "packing"
    ]);
  }

  if (access.orders && access.sales) {
    stats.push([
      "Delivered sales today",
      money(todaySales),
      "sales"
    ]);
  }

  if (access.orders && access.accounts) {
    stats.push(
      ["COD collected",sum("Collected"),"accounts"],
      ["COD due",sum("Due"),"accounts"]
    );
  }

  function update() {
    reload(value=>value+1);

    if (access.orders) refresh();
  }

  const type = partner
    ? "partner"
    : franchise ? "franchise" : "store";

  const today = new Date().toLocaleDateString("en-IN", {
    timeZone:"Asia/Kolkata",weekday:"short",day:"numeric",month:"short",year:"numeric"
  });
  const actions = modules.filter(([tab])=>access[tab]);
  return <section className={"ops desk "+type}>
    <header className="desk-banner">
      <div className="desk-emblem"><Icon name="store"/></div>
      <div>
        <small>{store.branchCode} · {managementModeLabel(store.managementMode)}</small>
        <h1>{store.branchName}</h1>
        {info && <p>{[info.address?.city,info.address?.state].filter(Boolean).join(", ")}</p>}
      </div>
      <div className="desk-date">
        <span>{today} · IST</span>
        {info && <b className={info.enabled?"online":"offline"}>
          {info.enabled ? "Marketplace on · "+info.radius+" km" : "Marketplace off · Contact Super Admin"}
        </b>}
      </div>
    </header>

    <div className="st-head">
      <h2>Daily overview</h2>

      <button
        className="st-btn"
        onClick={update}
        disabled={access.orders && loading}
      >
        <Icon name="refresh"/> Refresh
      </button>
    </div>

    {access.orders && (error || loading)
      ? <p role="status">
          {error || "Loading orders..."}
        </p>
      : !!stats.length && <>
          <div className="ops-stats">
            {stats.map(([label,value,tab])=>
              <button
                key={label}
                onClick={()=>onChangeTab(tab)}
              >
                <span>{label}</span>
                <i><Icon name={({"Orders today":"orders","New orders":"clock","Ready for pickup":"delivery","Pending packing":"packing","Delivered sales today":"sales"})[label]||"rupee"}/></i>
                <strong>{value}</strong>
              </button>
            )}
          </div>

          <small>
            Today follows India time.
            Totals are based on loaded orders.
          </small>
        </>
    }


    {access.orders && (
      <DeliveryMonitor
        orders={visibleOrders.filter(order =>
          order.store?.branchId &&
          String(order.store.branchId) === String(id) &&
          String(order.store.organizationId) ===
            String(store.organizationId)
        )}
        loading={loading}
        error={error}
      />
    )}

    <div className="ops-panels">

      {access.orders && <article>
        <h2>Open orders {!loading && !error && <span className="desk-count">{open.length}</span>}</h2>

        {!error && !loading && <>
          <div className="ops-stages">
            {["",...stages].map((key,index)=>
              <button
                key={key}
                aria-pressed={stage===key}
                onClick={()=>filter(key)}
              >
                {index?labels[index-1]:"All"}
                {" ("}
                {open.filter(
                  order=>!key||order.status===key
                ).length}
                {")"}
              </button>
            )}
          </div>

          {!queue.length &&
            <p>No orders in this queue.</p>}

          {queue.slice(0,8).map(order=>
            <div className="ops-line" key={order.orderId}>
              <div>
                <b>{order.orderId}</b>
                <small>
                  {order.status}
                  {" · "}
                  {order.riderName||"Rider not assigned"}
                </small>
              </div>

              <b>{money(order.total)}</b>
            </div>
          )}

          <button
            className="st-link"
            onClick={()=>onChangeTab("orders")}
          >
            Manage all orders &rarr;
          </button>
        </>}
      </article>}

      {stockAllowed && <article>
        <h2>Stock alerts</h2>

        {failed
          ? <p role="alert">
              Stock unavailable. Use Refresh to retry.
            </p>
          : !info
            ? <p>Checking stock...</p>
            : <>
                <p>
                  {info.inventory.total} listings
                  {" · "}{info.inventory.low} low
                  {" · "}{info.inventory.empty} out of stock
                </p>

                {info.alerts.map(row=>
                  <div className="ops-line" key={row._id}>
                    <div>
                      <b>{row.name}</b>
                      <small>{row.unit}</small>
                    </div>

                    <span>
                      {row.quantityOnHand
                        ? row.quantityOnHand+" left"
                        : "Sold out"}
                    </span>
                  </div>
                )}

                {info.inventory.total > 0 && !info.inventory.low && !info.inventory.empty &&
                  <p className="desk-ok">No low-stock or sold-out items.</p>}
                {!info.inventory.total &&
                  <p>No active inventory listings.</p>}

                <button
                  className="st-link"
                  onClick={()=>onChangeTab("inventory")}
                >
                  Update stock &rarr;
                </button>
              </>
        }
      </article>}

    </div>
    {!!actions.length && <details className="desk-links" open={!access.orders && !stockAllowed}>
      <summary>Manage your store</summary>
      <div>{actions.map(([tab,title,description])=>
        <button key={tab} type="button" title={description} onClick={()=>onChangeTab(tab)}>
          {title}<Icon name="arrow"/>
        </button>)}</div>
    </details>}

    {access.orders && (
      <Suspense fallback={
        <div className="st-panel" role="status">
          Loading store analytics...
        </div>
      }>
        <BusinessAnalytics
          orders={visibleOrders}
          loading={loading}
          error={error}
          showSales={access.sales}
          showPayments={access.accounts}
          showStores={false}
        />
      </Suspense>
    )}

  </section>;
}
