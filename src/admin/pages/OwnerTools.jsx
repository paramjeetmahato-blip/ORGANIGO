import {useEffect,useState} from "react";
import API from "../../services/api";
import {getToken} from "../../utils/auth";
import Icon from "../components/Icon";

async function request(path,signal,body) {
  const token=getToken();
  const res=await fetch(API+"/api/super-admin/"+path,{
    cache:"no-store",signal,method:body?"PATCH":"GET",
    headers:{Authorization:"Bearer "+token,...(body?{"Content-Type":"application/json"}:{})},
    body:body?JSON.stringify(body):undefined
  });
  const data=await res.json();
  if(token!==getToken()) throw Error("Session changed. Reload the page.");
  if(!res.ok) throw Error(data.message||"Unable to load records.");
  return data;
}
function useReport(path) {
  const [version,refresh]=useState(0);
  const [state,set]=useState({});
  useEffect(()=>{
    const controller=new AbortController();
    request(path,controller.signal).then(data=>{
      if(!controller.signal.aborted)set({path,version,data});
    }).catch(e=>{if(!controller.signal.aborted)set({path,version,error:e.message});});
    return ()=>controller.abort();
  },[path,version]);
  return [state.path===path&&state.version===version?state:{},()=>refresh(n=>n+1)];
}
function Report({state,retry,children}) {
  if(state.error)return <p role="alert">{state.error} <button className="st-link" onClick={retry}>Retry</button></p>;
  return state.data?children:<p role="status">Loading…</p>;
}
const date=value=>value?new Date(value).toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Kolkata"}):"—";
function History({id}) {
  const [state,retry]=useReport("customers/"+id+"/orders");
  return <div className="oc-history">
    <strong>Recent orders · Latest 20</strong>
    <Report state={state} retry={retry}>
      {state.data?.orders.length===0 && <p>No orders yet.</p>}
      {state.data?.orders.map(o=><div key={o.orderId}>
        <span>{o.orderId} · {date(o.createdAt)}<small>{o.store?.name}</small></span>
        <span>{o.status}<small>{o.paymentStatus}</small></span>
        <strong>₹{Number(o.total).toLocaleString("en-IN")}</strong>
      </div>)}
    </Report>
  </div>;
}
export function CustomerDirectory(){
  const [term,setTerm]=useState("");
  const [filter,setFilter]=useState({q:"",status:""});
  const [pages,setPages]=useState([""]);
  const [expanded,expand]=useState("");
  const [busy,setBusy]=useState(false);
  const [notice,notify]=useState("");
  const [state,retry]=useReport("customers?"+new URLSearchParams({...filter,...(pages.at(-1)?{before:pages.at(-1)}:{})}));
  function search(next){setFilter(next);setPages([""]);expand("");notify("");}
  async function toggle(c){
    const action=c.active?"Block":"Unblock";
    if(busy||!window.confirm(action+" "+c.name+" (•••• "+c.last4+")? "+(c.active?"This signs them out and prevents login.":"They can sign in again.")))return;
    setBusy(true);
    try{
      await request("customers/"+c.id+"/status",AbortSignal.timeout(15000),{active:!c.active});
      setPages([""]);expand("");retry();notify(c.name+(c.active?" blocked.":" unblocked."));
    }catch(e){notify(e.message);retry();}
    finally{setBusy(false);}
  }
  return <div className="st-stack oc">
    <div className="st-head"><div><span className="st-overline">Customer management</span><h1>All customers</h1></div>
      <button className="st-btn" disabled={busy} onClick={retry}><Icon name="refresh"/>Refresh</button></div>
    <section className="st-panel">
      <form onSubmit={e=>{e.preventDefault();search({...filter,q:term.trim()})}}>
        <input type="search" maxLength={60} aria-label="Search customers" placeholder="Name or last 4 digits" value={term} onChange={e=>setTerm(e.target.value)}/>
        <select aria-label="Account status" value={filter.status} onChange={e=>search({q:term.trim(),status:e.target.value})}>
          <option value="">All accounts</option><option value="active">Active</option><option value="blocked">Blocked</option>
        </select>
        <button className="st-btn">Search</button>
        <button type="button" className="st-link" onClick={()=>{setTerm("");search({q:"",status:""});}}>Reset</button>
      </form>
      {notice&&<p role="status">{notice}</p>}
      <Report state={state} retry={retry}>
        {!state.data?.customers.length && <p>No customers found.</p>}
        {state.data?.customers.map(c=><article key={c.id}>
          <div className="oc-row">
            <div><strong>{c.name}</strong><small>•••• {c.last4} · Joined {date(c.joined)}</small></div>
            <span className={c.active?"oc-good":"oc-bad"}>{c.active?"Active":"Blocked"}</span>
            <button className="st-link" aria-expanded={expanded===c.id} onClick={()=>expand(expanded===c.id?"":c.id)}>{expanded===c.id?"Close history":"Order history"}</button>
            <button className={c.active?"oc-block":"st-btn"} disabled={busy} onClick={()=>toggle(c)}>{c.active?"Block":"Unblock"}</button>
          </div>
          {expanded===c.id&&<History id={c.id}/>}
        </article>)}
        {(pages.length>1||state.data?.next)&&<footer>
          <button disabled={pages.length===1} onClick={()=>setPages(pages.slice(0,-1))}>Previous</button>
          Page {pages.length}
          <button disabled={!state.data?.next} onClick={()=>setPages([...pages,state.data.next])}>Next</button>
        </footer>}
      </Report>
    </section>
  </div>;
}
export function SystemHealth(){
  const [state,retry]=useReport("monitoring");
  const p=state.data?.performance;
  return <div className="st-stack oc">
    <div className="st-head"><h1>System health</h1><button className="st-btn" onClick={retry}>Refresh</button></div>
    <Report state={state} retry={retry}>
      {p&&<section className="st-panel"><h2>Current API server</h2>
        <small>Updated {new Date(p.collectedAt).toLocaleString("en-IN")}</small>
        {[["Database",state.data.database.status],["Uptime",Math.floor(p.uptimeSeconds/60)+" min"],["CPU usage",p.cpu.processPercent+"%"],["Memory",p.memory.rssMB+" MB"],["Event loop delay (p95)",p.eventLoop.p95Ms==null?"—":p.eventLoop.p95Ms+" ms"]].map(([label,value])=><div className="oc-metric" key={label}>{label}<strong>{value}</strong></div>)}
      </section>}
    </Report>
  </div>;
}
