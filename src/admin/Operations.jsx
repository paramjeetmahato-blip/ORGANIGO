import {money,paymentState} from "./store";
import "./operations.css";

export default function Operations({orders,stores,partner,onChangeTab,loading,error}) {
  const open=orders.filter(o=>["Order Placed","Confirmed","Packed","Out for Delivery"].includes(o.status));
  const count=status=>open.filter(o=>o.status===status).length;
  const sum=state=>money(orders.filter(o=>paymentState(o)===state).reduce((n,o)=>n+o.total,0));
  const stats=partner?[["New orders",count("Order Placed")],["Ready for pickup",count("Packed")],["Cash collected",sum("Collected")],["Cash due",sum("Due")]]:
    [["Awaiting confirmation",count("Order Placed")],["To pack",count("Confirmed")],["Packed",count("Packed")],["Out for delivery",count("Out for Delivery")]];
  return <section className={"ops "+(partner?"partner":"store")}>
    <header><small>{partner?"PARTNER STORE":"STORE OPERATIONS"}</small>
      <h1>{partner?"Orders & collections":"Dispatch desk"}</h1>
      <p>{stores.map(s=>s.branchName).join(" · ")||"Ask your Super Admin to assign an active store."}</p>
      <button onClick={()=>onChangeTab("orders")}>Manage orders →</button>
      <button onClick={()=>onChangeTab(partner?"payments":"riders")}>{partner?"Transactions":"Manage riders"} →</button>
      <button disabled={!stores.length} onClick={()=>onChangeTab("inventory")}>Products &amp; stock &rarr;</button>
    </header>
    {error || loading ? <p role="status">{error||"Loading orders…"}</p>:<>
    <div className="ops-stats">{stats.map(([label,value])=><article key={label}>{label}<strong>{value}</strong></article>)}</div>
    <h2>{partner?"Open orders":"Dispatch queue"} ({open.length})</h2>
    {!open.length && <p>No active orders right now.</p>}
    {open.map(o=><article key={o.orderId}><b>{o.store?.name} · {o.status}</b><p>{o.orderId} · {money(o.total)}</p>
      <small>{o.riderName||"Rider not assigned"}</small></article>)}</>}
  </section>;
}
