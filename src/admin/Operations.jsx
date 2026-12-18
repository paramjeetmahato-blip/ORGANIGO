import {useEffect,useState} from "react";
import {money,paymentState} from "./store";
import {summarizeOrders} from "./orderSummary.mjs";
import API from "../services/api";
import {getToken} from "../utils/auth";
import "./operations.css";

const stages=["Order Placed","Confirmed","Packed","Out for Delivery"];
const labels=["New orders","To pack","Ready for pickup","On the way"];

export default function Operations({orders,stores,partner,franchise,onChangeTab,loading,error,refresh}) {
  const store=stores[0];
  const id=store?._id;
  const [info,setInfo]=useState(null);
  const [failed,setFailed]=useState(false);
  const [tick,reload]=useState(0);
  const [stage,filter]=useState("");
  useEffect(()=>{
    if(!id)return;
    const controller=new AbortController();
    fetch(API+"/api/commerce/"+id+"/rates/overview",{
      signal:controller.signal,headers:{Authorization:"Bearer "+getToken()}
    }).then(async response=>{
      if(!response.ok)throw Error();
      const data=await response.json();
      if(!controller.signal.aborted)setInfo(data);
    }).catch(()=>{if(!controller.signal.aborted)setFailed(true)});
    return ()=>controller.abort();
  },[id,tick]);

  if(!store)return <p role="status">Ask your Super Admin to assign an active store.</p>;
  const open=orders.filter(o=>stages.includes(o.status));
  const queue=open.filter(o=>!stage || o.status===stage)
    .sort((a,b)=>new Date(a.orderDate||a.createdAt)-new Date(b.orderDate||b.createdAt));
  const {todayOrders,todaySales}=summarizeOrders(orders);
  const sum=state=>money(orders.filter(o=>paymentState(o)===state).reduce((n,o)=>n+Number(o.total||0),0));
  const stats=partner
    ? [["Ready for pickup",open.filter(o=>o.status==="Packed").length,"orders"],["Delivered today",money(todaySales),"payments"],["COD collected",sum("Collected"),"payments"],["COD due",sum("Due"),"payments"]]
    : [["Orders today",todayOrders,"orders"],["Delivered today",money(todaySales),"payments"],["Awaiting dispatch",open.filter(o=>o.status!=="Out for Delivery").length,"orders"],["COD due",sum("Due"),"payments"]];
  function update(){
    setFailed(false);
    setInfo(null);
    reload(value=>value+1);
    refresh();
  }
  const type=partner?"partner":franchise?"franchise":"store";
  return <section className={"ops "+type}>
    <header>
      <small>{partner?"PARTNER STORE":franchise?"FRANCHISE":"STORE OPERATIONS"} &middot; {store.branchCode}</small>
      <h1>{store.branchName}</h1>
      <p>{[info?.address?.city,info?.address?.state].filter(Boolean).join(", ")}
        {info && <span className="ops-zone">{info.enabled?"Marketplace enabled / "+info.radius+" km":"Marketplace off / Contact Super Admin"}</span>}
      </p>
      <button onClick={()=>onChangeTab("orders")}>{partner?"Manage pickups":"Manage orders"} &rarr;</button>
      <button onClick={()=>onChangeTab("inventory")}>Products &amp; stock</button>
      <button onClick={()=>onChangeTab("riders")}>Riders</button>
      <button onClick={()=>onChangeTab("payments")}>Transactions</button>
    </header>
    <div className="st-head">
      <h2>{partner?"Pickup & collections":franchise?"Branch performance":"Dispatch desk"}</h2>
      <button className="st-btn" onClick={update} disabled={loading}>Refresh</button>
    </div>
    {error || loading ? <p role="status">{error||"Loading orders..."}</p>:<>
      <div className="ops-stats">{stats.map(([label,value,tab])=>
        <button key={label} onClick={()=>onChangeTab(tab)}>{label}<strong>{value}</strong></button>)}</div>
      <small>Today follows India time. COD totals cover all loaded orders.</small>
    </>}
    <div className="ops-panels">
      <article>
        <h2>Open orders</h2>
        {!error && !loading && <>
          <div className="ops-stages">{["",...stages].map((key,index)=>
            <button key={key} aria-pressed={stage===key} onClick={()=>filter(key)}>
              {index?labels[index-1]:"All"} ({open.filter(o=>!key||o.status===key).length})
            </button>)}</div>
          {!queue.length && <p>No orders in this queue.</p>}
          {queue.slice(0,8).map(o=><div className="ops-line" key={o.orderId}>
            <div><b>{o.orderId}</b><small>{o.status} &middot; {o.riderName||"Rider not assigned"}</small></div>
            <b>{money(o.total)}</b></div>)}
          <button className="st-link" onClick={()=>onChangeTab("orders")}>Manage all orders &rarr;</button>
        </>}
      </article>
      <article>
        <h2>Stock alerts</h2>
        {failed?<p role="alert">Stock unavailable. Use Refresh to retry.</p>:!info?<p>Checking stock...</p>:<>
          <p>{info.inventory.total} listings &middot; {info.inventory.low} low &middot; {info.inventory.empty} out of stock</p>
          {info.alerts.map(row=><div className="ops-line" key={row._id}>
            <div><b>{row.name}</b><small>{row.unit}</small></div>
            <span>{row.quantityOnHand?row.quantityOnHand+" left":"Sold out"}</span>
          </div>)}
          {!info.inventory.total && <p>Add your first product or set a price and stock for a shared item.</p>}
          <button className="st-link" onClick={()=>onChangeTab("inventory")}>Update stock &rarr;</button>
        </>}
      </article>
    </div>
  </section>;
}
