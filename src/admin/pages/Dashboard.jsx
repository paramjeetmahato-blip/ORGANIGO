import Icon from "../components/Icon";
import { money, paymentState, services } from "../store";

export default function Dashboard({currentUser, orders, ordersLoading, ordersError, pendingOrders,
  deliveredOrders, totalRevenue, onRefreshOrders, onChangeTab, todayOrders, todaySales, delivery, onAdd}) {
  const collected = orders.filter(o=>paymentState(o)==="Collected").reduce((n,o)=>n+o.total,0);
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
    <section><div className="st-head"><h2>Add products by service</h2>
      <button className="st-link" onClick={()=>onChangeTab("inventory")}>Inventory <Icon name="arrow"/></button></div>
      <div className="st-services">{services.map(([label,image])=>
        <button key={image} onClick={()=>onAdd(label)}><img src={"/services/"+image+".jpg"} alt=""/><strong>{label}</strong><span><Icon name="plus"/> Add</span></button>)}</div>
    </section>
    <div className="st-columns">
      <section className="st-panel"><div className="st-head"><h2>Recent orders</h2>
        <button className="st-link" onClick={()=>onChangeTab("orders")}>View all <Icon name="arrow"/></button></div>
        {ordersError || ordersLoading || !orders.length ? <div className="st-empty"><Icon name="orders"/><strong>{ordersError?"Orders unavailable":ordersLoading?"Loading orders…":"No orders yet"}</strong>
          <span>{ordersError?"Refresh to try again.":!ordersLoading && "New orders will appear here."}</span></div> :
          orders.slice(0,5).map(o=><div className="st-order" key={o.orderId}><div><strong>{o.customer?.name}</strong><small>{o.orderId}</small></div><span>{o.status}</span><b>{money(o.total)}</b></div>)}
      </section>
      <section className="st-panel"><h2>Store controls</h2>
        {[
          ["delivery","Delivery",delivery ? (delivery.active?"Active · "+delivery.radius+" km":"Paused"):"Check settings"],
          ["categories","Categories","Organise your catalogue"],
          ["payments","Payments","Review transactions"]
        ].map(([id,label,note])=><button className="st-row" key={id} onClick={()=>onChangeTab(id)}><Icon name={id}/><div><strong>{label}</strong><small>{note}</small></div><Icon name="arrow"/></button>)}
      </section>
    </div>
  </div>;
}
