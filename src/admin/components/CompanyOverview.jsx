import {useEffect,useState} from "react";
import API from "../../services/api";
import {getToken} from "../../utils/auth";
import {money} from "../utils/store";
import Icon from "./Icon";
import "../../styles/admin/CompanyControl.css";

function todayIST(){
  const parts=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date()).map(p=>[p.type,p.value]));
  return parts.year+"-"+parts.month+"-"+parts.day;
}
const fields=[
  ["orders","Orders placed","orders",false,"orders"],
  ["clock","Open orders","open",false,"orders"],
  ["check","Completed orders","completed",false,"orders"],
  ["orders","Cancelled orders","cancelled",false,"orders"],
  ["rupee","Delivered order value","deliveredOrderValue",true,"orders"],
  ["payments","COD collected","codCollected",true,"payments"],
  ["clock","Delivered COD due","codDue",true,"payments"],
  ["orders","Sandbox orders","sandboxOrders",false,"orders"]
];

export default function CompanyOverview({onChangeTab}){
  const today=todayIST();
  const [filters,setFilters]=useState({from:today,to:today,city:"",branch:""});
  const [applied,setApplied]=useState(filters);
  const [stores,setStores]=useState([]);
  const [state,setState]=useState({loading:true,data:null,error:""});
  const [refresh,setRefresh]=useState(0);
  const token=getToken();
  useEffect(()=>{
    const controller=new AbortController();
    setState({loading:true,data:null,error:""});
    fetch(API+"/api/orders/company-overview?"+new URLSearchParams(applied),{
      cache:"no-store",signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)]),
      headers:{Authorization:"Bearer "+token}
    }).then(async response=>{
      const data=await response.json();
      if(!response.ok||!data.success)throw Error(data.message||"Unable to load company overview.");
      if(!controller.signal.aborted&&getToken()===token){
        setStores(data.stores);
        setState({loading:false,data:data.metrics,performance:data.performance,error:""});
      }
    }).catch(error=>{
      if(!controller.signal.aborted&&getToken()===token)setState({loading:false,data:null,error:error.message||"Overview unavailable."});
    });
    return ()=>controller.abort();
  },[applied,refresh,token]);
  const cities=[...new Set(stores.map(s=>s.city).filter(Boolean))].sort();
  const set=(key,value)=>setFilters(prev=>({...prev,[key]:value,...(key==="city"?{branch:""}:{})}));
  return <section className="company-overview" aria-label="Company order overview">
    <form className="company-filters" onSubmit={e=>{e.preventDefault();setApplied({...filters});}}>
      <label>From<input type="date" value={filters.from} max={filters.to||today} required onChange={e=>set("from",e.target.value)}/></label>
      <label>To<input type="date" value={filters.to} min={filters.from} max={today} required onChange={e=>set("to",e.target.value)}/></label>
      <label>City<select value={filters.city} onChange={e=>set("city",e.target.value)}><option value="">All cities</option>{cities.map(c=><option key={c}>{c}</option>)}</select></label>
      <label>Store<select value={filters.branch} onChange={e=>set("branch",e.target.value)}><option value="">All stores</option>{stores.filter(s=>!filters.city||s.city===filters.city).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      <button className="st-primary" type="submit">Apply filters</button>
      <button className="st-btn" type="button" onClick={()=>setRefresh(v=>v+1)} disabled={state.loading}><Icon name="refresh"/>Refresh</button>
    </form>
    <div className="company-scope">Orders placed {applied.from} – {applied.to} (IST). Status and collection as of now.</div>
    {state.error&&<p role="alert">{state.error}</p>}
    <div className="company-kpis" aria-busy={state.loading}>{fields.map(([icon,label,key,currency,tab])=>
      <button key={key} type="button" onClick={()=>onChangeTab(tab)}>
        <span><Icon name={icon}/>{label}</span>
        <strong>{state.data?(currency?money(state.data[key]):state.data[key]):"—"}</strong>
      </button>)}
    </div>
    <p className="company-metric-note">Delivered order value and COD totals describe the selected order cohort, not earned revenue, profit, settlements or cash-flow for the period. Sandbox orders are excluded from monetary totals.</p>
    <section className="st-panel">
      <div className="st-head"><h2>Store performance</h2><button className="st-link" type="button" onClick={()=>onChangeTab("store-admins")}>Stores &amp; managers</button></div>
      {state.data && !state.performance?.length && <p>No orders in this scope.</p>}
      {state.performance?.map(row=><div className="st-order" key={String(row._id)}><div><strong>{stores.find(s=>s.id===String(row._id))?.name||row.name}</strong><small>{row.orders} orders</small></div><span>{money(row.codDue)} COD due</span><b>{money(row.codCollected)} collected</b></div>)}
      {state.performance?.length===100&&<small>Showing up to 100 stores by order count. Use filters to narrow the scope.</small>}
    </section>
  </section>;
}
