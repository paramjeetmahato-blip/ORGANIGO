import {useEffect,useState} from "react";
import Icon from "../components/Icon";
import {money} from "../utils/store";
import {dispatchRows,stages} from "../utils/dispatchQueue.mjs";
import "../../styles/admin/dispatch.css";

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


export default function Dispatch({orders,store,tracking,loading,error,refresh,onChangeTab}){
  const [stage,filter]=useState("");
  const rows=dispatchRows(orders,store);
  const queue=rows.filter(order=>!stage || order.status===stage);
  if(!store) return null;
  return <section className="ops desk dispatch-work">
    <div className="st-head">
      <div>
        <small>{store.branchName} · {store.branchCode}</small>
        <h1>{tracking?"Live deliveries":"Dispatch desk"}</h1>
      </div>
      <button className="st-btn" disabled={loading} onClick={()=>refresh()}><Icon name="refresh"/> Refresh</button>
    </div>
    {tracking ? <DeliveryMonitor orders={rows} loading={loading} error={error}/> :
      <div className="dispatch-board">
        {loading || error ? <p role="status">{error||"Loading orders…"}</p> : <>
          <div className="dispatch-filters" role="group" aria-label="Order stage">
            {stages.map(([status,label,icon])=>
              <button key={status} aria-pressed={stage===status} onClick={()=>filter(status)}>
                <Icon name={icon}/><span>{label}</span>
                <strong>{status?rows.filter(o=>o.status===status).length:rows.length}</strong>
              </button>)}
          </div>
          <article>
            <div className="st-head">
              <h2>{stages.find(([key])=>stage===key)[1]} ({queue.length})</h2>
              <button className="st-link" onClick={()=>onChangeTab("orders")}>Manage orders &rarr;</button>
            </div>
            {!queue.length && <p className="dispatch-empty">No orders at this stage.</p>}
            {queue.map(order=><div className="dispatch-row" key={order.orderId}>
              <strong>{order.orderId}</strong>
              <span className="dispatch-status">{order.status}</span>
              <span>{order.riderName||"Rider not assigned"}</span>
              <b>{money(order.total)}</b>
            </div>)}
          </article>
        </>}
      </div>}
  </section>;
}
