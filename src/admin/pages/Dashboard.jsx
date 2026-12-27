import { lazy, Suspense } from "react";

const BusinessAnalytics = lazy(
  () => import("../components/BusinessAnalytics")
);
import Icon from "../components/Icon";
import { money, paymentState } from "../utils/store";

export function AnalyticsPage(props) {
  return <Suspense fallback={<p role="status">Loading analytics…</p>}>
    <BusinessAnalytics {...props}/>
  </Suspense>;
}

export default function Dashboard({currentUser, orders, ordersLoading, ordersError, pendingOrders,
  deliveredOrders, totalRevenue, onRefreshOrders, onChangeTab, todayOrders, todaySales, delivery, riders}) {
  const collected = orders.filter(o=>paymentState(o)==="Collected").reduce((n,o)=>n+o.total,0);
  const breakdown = new Map();
  for (const order of orders) {
    const key = order.store?.branchId || order.store?.code || "main";
    const row = breakdown.get(key) || { name: order.store?.name || order.store?.code || "Main store", count: 0, collected: 0, due: 0 };
    row.count++;
    if (paymentState(order) === "Collected") row.collected += Number(order.total);
    if (paymentState(order) === "Due") row.due++;
    breakdown.set(key, row);
  }
  const stats = [
    ["orders","Orders today",todayOrders,orders.length+" total orders","orders"],
    ["clock","Active orders",pendingOrders,deliveredOrders+" delivered","orders"],
    ["rupee","Delivered today",money(todaySales),money(totalRevenue)+" all time","orders"],
    ["payments","Cash collected",money(collected),orders.filter(o=>paymentState(o)==="Due").length+" awaiting collection","payments"]
  ];
  return <div className="st-stack">
    <div className="st-head"><div><span className="st-overline">{new Date().toLocaleDateString("en-IN",{weekday:"long",day:"numeric",month:"long",timeZone:"Asia/Kolkata"})}</span>
      <h1>Welcome back, {currentUser.name?.split(" ")[0] || "Admin"}</h1></div>
      <button className="st-btn" aria-label="Refresh" onClick={onRefreshOrders} disabled={ordersLoading}><Icon name="refresh"/>{ordersLoading?"Loading":"Refresh"}</button>
    </div>
    {ordersError && <p role="alert">{ordersError}</p>}
    <div className="st-stats">{stats.map(([icon,label,value,note,tab])=>
      <button key={icon} onClick={()=>onChangeTab(tab)}>
        <span><i><Icon name={icon}/></i>{label}</span>
        <strong>{ordersError || ordersLoading?"—":value}</strong><small>{ordersError || ordersLoading?"":note}</small>
      </button>)}</div>

    <button className="st-btn" onClick={()=>onChangeTab("analytics")}><Icon name="analytics"/>View business analytics</button>
    <section className="st-panel">
      <div className="st-head"><h2>Store performance</h2>
        <button className="st-link" onClick={()=>onChangeTab("store-admins")}>Stores &amp; admins <Icon name="arrow"/></button>
      </div>
      {!ordersError && !ordersLoading && !breakdown.size && <p>Store totals will appear with the first order.</p>}
      {!ordersError && !ordersLoading && [...breakdown].sort((a,b)=>b[1].count-a[1].count).map(([id,row])=>
        <div className="st-order" key={id}><div><strong>{row.name}</strong><small>{row.count} orders</small></div>
          <span>{row.due} awaiting payment</span><b>{money(row.collected)} collected</b></div>)}
    </section>
    <div className="st-columns">
      <section className="st-panel"><div className="st-head"><h2>Recent orders</h2>
        <button className="st-link" onClick={()=>onChangeTab("orders")}>View all <Icon name="arrow"/></button></div>
        {ordersError || ordersLoading || !orders.length ? <div className="st-empty"><Icon name="orders"/><strong>{ordersError?"Orders unavailable":ordersLoading?"Loading orders…":"No orders yet"}</strong>
          <span>{ordersError?"Refresh to try again.":!ordersLoading && "New orders will appear here."}</span></div> :
          orders.slice(0,5).map(o=><div className="st-order" key={o.orderId}><div><strong>{o.customer?.name}</strong><small>{o.orderId}</small></div><span>{o.status}</span><b>{money(o.total)}</b></div>)}
      </section>
      <section className="st-panel"><h2>Business controls</h2>
        {[
          ["delivery","Delivery",delivery ? (delivery.active?"Active · "+delivery.radius+" km":"Paused"):"Check settings"],
          ["store-admins","Stores & admins","Manage access and branches"],
          ["riders","Rider oversight",riders.length+" rider profiles"],
          ["about","Business licences","Manage public registrations"],
          ["payments","Payments","Review transactions"]
        ].map(([id,label,note])=><button className="st-row" key={id} onClick={()=>onChangeTab(id)}><Icon name={id}/><div><strong>{label}</strong><small>{note}</small></div><Icon name="arrow"/></button>)}
      </section>
    </div>
  </div>;
}
