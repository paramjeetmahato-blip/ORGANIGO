import {useEffect,useState,useRef} from "react";
export default function PeriodControl({books,request,pending}){
 const [data,setData]=useState(null),[error,setError]=useState(""),[notice,setNotice]=useState(""),[date,setDate]=useState(""),[reason,setReason]=useState(""),[busy,setBusy]=useState(false);
 const guard=useRef(false);
 async function load(signal){
  const r=await request("/company/period-control","GET",signal);
  if(String(r.companyId)!==String(books.id)||!r.period||!Array.isArray(r.events))throw Error("Period control response mismatch.");
  setData(r);setDate(r.todayIST);return r;
 }
 useEffect(()=>{const c=new AbortController();load(c.signal).catch(e=>{if(!c.signal.aborted)setError(e.message);});return()=>c.abort();},[books.id]);
 async function refresh(){
  if(guard.current)return;guard.current=true;setBusy(true);setError("");
  try{await load();}catch(e){setData(null);setError(e.message);}finally{guard.current=false;setBusy(false);}
 }
 async function submit(action){
  if(guard.current||!data||pending||!books.active)return;
  const target=action==="LOCK"?date:null;
  if(!window.confirm(action==="LOCK"?"Lock all posting dates up to and including "+date+" (IST)? New vouchers dated within that period will be blocked.":"Reopen all locked posting dates? This does not edit any posted voucher. Confirm only after review."))return;
  guard.current=true;setBusy(true);setError("");setNotice("");
  try{
   await request("/company/period-control","POST",undefined,new Blob([JSON.stringify({companyId:String(books.id),action,lockedThrough:target,expectedVersion:data.period.version,expectedLockedThrough:data.period.lockedThrough,reason})],{type:"application/json"}));
   await load();setReason("");setNotice("Period control updated. No journal was created.");
  }catch(e){setData(null);setError(e.message+" Refresh to verify the current state before retrying.");}
  finally{guard.current=false;setBusy(false);}
 }
 return <section className="fc-ledger-action">
  <div className="fc-ledger-buttons"><h2>Accounting period control</h2><button className="st-btn" disabled={busy} onClick={refresh}>Refresh status</button></div>
  <p>Company-wide posting lock · India Standard Time. This is not financial year closing or tax filing. Existing vouchers and reports remain unchanged.</p>
  {error&&<p role="alert" className="fc-error">{error}</p>}{notice&&<p role="status">{notice}</p>}
  {data&&<>
   <p><strong>{data.period.lockedThrough?"Locked through "+data.period.lockedThrough:"No dates locked"}</strong> · Server date {data.todayIST}</p>
   {pending&&<p role="alert">Resolve the pending transaction before changing period control.</p>}
   {!books.active&&<p role="alert">Company inactive. Changes are disabled.</p>}
   <label>Lock through date<input type="date" min="1900-01-01" max={data.todayIST} value={date} disabled={busy} onChange={e=>setDate(e.target.value)}/></label>
   <label>Reason<input value={reason} minLength={5} maxLength={250} disabled={busy} onChange={e=>setReason(e.target.value)}/></label>
   <div className="fc-ledger-buttons">
   <button className="st-btn" disabled={busy||pending||!books.active||reason.trim().length<5||!date||date>data.todayIST||(data.period.lockedThrough&&date<=data.period.lockedThrough)} onClick={()=>submit("LOCK")}>Lock through date</button>
   <button className="st-btn" disabled={busy||pending||!books.active||reason.trim().length<5||!data.period.lockedThrough} onClick={()=>submit("REOPEN")}>Reopen locked dates</button></div>
   <p>Reversals are new vouchers dated on the current server date and cannot change historical journals.</p>
   <h3>Period audit history</h3><div className="st-scroll"><table><thead><tr><th>Event</th><th>Previous lock</th><th>New lock</th><th>Reason</th><th>Time (IST)</th><th>Actor</th></tr></thead><tbody>{data.events.map(e=><tr key={e.version}><td>{e.event}</td><td>{e.previousLockedThrough||"Open"}</td><td>{e.lockedThrough||"Open"}</td><td>{e.reason}</td><td>{new Date(e.createdAt).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})}</td><td>{e.actorId}</td></tr>)}</tbody></table></div>
   {!data.events.length&&<p>No period changes recorded.</p>}{data.hasMore&&<p>Showing most recent 100 events.</p>}
  </>}
 </section>;
}
