import {useRef,useState} from "react";
const human=value=>String(value||"").toLowerCase().replaceAll("_"," ").replace(/^./,c=>c.toUpperCase());
export default function LedgerDirectory({accounts,groups,books,request,onUpdated}){
 const [query,setQuery]=useState("");
 const [type,setType]=useState("");
 const [group,setGroup]=useState("");
 const [status,setStatus]=useState("");
 const [selected,setSelected]=useState(null);
 const [reason,setReason]=useState("");
 const [error,setError]=useState("");
 const [busy,setBusy]=useState(false);
 const [history,setHistory]=useState(null);
 const lock=useRef(false);
 const custom=a=>!!books&&String(a.companyId)===String(books.id);
 const allGroups=type?(groups?.[type]||[]):Object.values(groups||{}).flat();
 const visible=accounts.filter(a=>(!type||a.type===type)&&(!group||a.group===group)&&
  (!status||(status==="active"?a.isActive:!a.isActive))&&
  (a.code+" "+a.name).toLowerCase().includes(query.trim().toLowerCase()));
 function select(a){setSelected(a);setReason("");setError("");setHistory(null);}
 async function change(e){
  e.preventDefault();if(lock.current||!selected||!books?.active||!custom(selected))return;
  lock.current=true;setBusy(true);setError("");
  try{
   const data=await request("/company/ledgers/status","POST",undefined,new Blob([JSON.stringify({companyId:String(books.id),ledgerId:String(selected._id),isActive:!selected.isActive,expectedVersion:selected.statusVersion??0,reason})],{type:"application/json"}));
   if(String(data.account?._id)!==String(selected._id)||String(data.account?.companyId)!==String(books.id)||data.account.isActive===selected.isActive)throw Error("Status could not be verified. Refresh accounts.");
   setSelected(null);onUpdated(data.account);
  }catch(e){setError(e.message+" Use Refresh to confirm the current status.");}
  finally{lock.current=false;setBusy(false);}
 }
 async function loadHistory(a){
  if(lock.current||!custom(a))return;
  lock.current=true;setBusy(true);setError("");setHistory(null);setSelected(null);
  try{
   const data=await request("/company/ledgers/"+encodeURIComponent(a._id)+"/history");
   if(String(data.companyId)!==String(books.id)||String(data.ledgerId)!==String(a._id)||!Array.isArray(data.events))throw Error("History response mismatch.");
   setHistory({name:a.name,events:data.events,hasMore:data.hasMore});
  }catch(e){setError(e.message);}
  finally{lock.current=false;setBusy(false);}
 }
 return <div className="fc-ledger-directory">
  <div className="fc-ledger-filters">
   <label>Search ledger<input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Name or code"/></label>
   <label>Classification<select value={type} onChange={e=>{setType(e.target.value);setGroup("");}}><option value="">All types</option>{Object.keys(groups||{}).map(id=><option key={id} value={id}>{human(id)}</option>)}</select></label>
   <label>Group<select value={group} onChange={e=>setGroup(e.target.value)}><option value="">All groups</option>{allGroups.map(id=><option key={id} value={id}>{human(id)}</option>)}</select></label>
   <label>Status<select value={status} onChange={e=>setStatus(e.target.value)}><option value="">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option></select></label>
  </div>
  <p>{visible.length} of {accounts.length} accounts · Standard accounts are protected.</p>
  {error&&<p role="alert" className="fc-error">{error}</p>}
  {selected&&<form className="fc-ledger-action" onSubmit={change}>
   <strong>{selected.isActive?"Deactivate":"Activate"} {selected.name} ({selected.code})</strong>
   <p>{selected.isActive?"Only unused company ledgers can be deactivated. Posted history is protected.":"The ledger will become available for permitted future postings."}</p>
   <label>Reason<input required minLength={5} maxLength={250} value={reason} onChange={e=>setReason(e.target.value)} disabled={busy}/></label>
   <div className="fc-ledger-buttons"><button type="submit" className="st-btn" disabled={busy||!books?.active||reason.trim().length<5}>{busy?"Checking…":"Confirm status change"}</button><button type="button" className="st-btn" disabled={busy} onClick={()=>setSelected(null)}>Cancel</button></div>
  </form>}
  {history&&<section className="fc-ledger-action">
   <div className="fc-ledger-buttons"><strong>{history.name} · Audit history</strong><button type="button" className="st-btn" onClick={()=>setHistory(null)}>Close</button></div>
   <div className="st-scroll"><table><thead><tr><th>Event</th><th>Time (IST)</th><th>Actor ID</th><th>Reason</th></tr></thead><tbody>
   {history.events.map((ev,i)=><tr key={i}><td>{human(ev.event)}</td><td>{new Date(ev.createdAt).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})}</td><td>{ev.actorId||"—"}</td><td>{ev.reason||"—"}</td></tr>)}
   </tbody></table></div>{!history.events.length&&<p>No audit history recorded.</p>}{history.hasMore&&<p>Showing most recent 100 events.</p>}
  </section>}
  <div className="st-scroll"><table><thead><tr><th>Code</th><th>Account</th><th>Classification</th><th>Group / Scope</th><th>Status</th><th>Actions</th></tr></thead><tbody>
  {visible.map(a=><tr key={a._id}><td>{a.code}</td><td>{a.name}</td><td>{human(a.type)}</td><td>{a.companyId?human(a.group||"CUSTOM"):"Standard"}</td><td>{a.isActive?"Active":"Inactive"}</td><td>{custom(a)?<div className="fc-ledger-buttons"><button type="button" className="st-btn" disabled={busy||!books.active} onClick={()=>select(a)}>{a.isActive?"Deactivate":"Activate"}</button><button type="button" className="st-btn" disabled={busy} onClick={()=>loadHistory(a)}>History</button></div>:"Protected"}</td></tr>)}
  </tbody></table></div>
  {!visible.length&&<p>No matching accounts.</p>}
 </div>;
}
