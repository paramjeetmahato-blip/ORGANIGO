import { lazy, Suspense } from "react";

const BusinessAnalytics = lazy(
  () => import("../components/BusinessAnalytics")
);
import Icon from "../components/Icon";
import { money } from "../utils/store";
import CompanyOverview from "../components/CompanyOverview";

export function AnalyticsPage(props) {
  return <Suspense fallback={<p role="status">Loading analytics…</p>}>
    <BusinessAnalytics {...props}/>
  </Suspense>;
}

export default function Dashboard({orders, ordersLoading, ordersError, onRefreshOrders, onChangeTab, delivery, riders}) {
  return <div className="st-stack">
    <div className="st-head"><div><span className="st-overline">{new Date().toLocaleDateString("en-IN",{weekday:"long",day:"numeric",month:"long",timeZone:"Asia/Kolkata"})}</span>
      <h1>Company Control Centre</h1></div>
      <button className="st-btn" aria-label="Refresh" onClick={onRefreshOrders} disabled={ordersLoading}><Icon name="refresh"/>{ordersLoading?"Loading":"Refresh"}</button>
    </div>
    {ordersError && <p role="alert">{ordersError}</p>}
    <CompanyOverview onChangeTab={onChangeTab}/>
    <button className="st-btn" onClick={()=>onChangeTab("analytics")}><Icon name="analytics"/>View business analytics</button>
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
