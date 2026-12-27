import VendorNetwork from "./VendorNetwork";
import {useState,useEffect} from "react";
import API from "../../services/api";
import {getToken} from "../../utils/auth";
import {vendorTypes} from "../utils/vendorTypes.mjs";
import "../../styles/admin/VendorDesk.css";

const money=n=>n==null?"—":(n/100).toLocaleString("en-IN",{style:"currency",currency:"INR"});
const percent=n=>n==null?"Not set":(n/100)+"%";
async function request(path,method="GET",body){
  const token=getToken();
  const res=await fetch(API+(path==="/create"?"/api/store-admins/partner":"/api/vendor-desk"+path),{
    method,cache:"no-store",signal:AbortSignal.timeout(16000),
    headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},
    body:body&&JSON.stringify(body)
  });
  const result=await res.json().catch(()=>null);
  if(!res.ok||!result||token!==getToken())throw Error(result?.message||"Refresh to check records before retrying.");
  return result;
}
function useData(path){
  const [result,set]=useState(null);
  useEffect(()=>{
    let live=true;
    request(path).then(data=>{if(live)set({data});}).catch(err=>{if(live)set({error:err.message});});
    return ()=>{live=false;};
  },[path]);
  return result||{};
}
function Terms({branch:b,done}){
  const [fixed,toggle]=useState(b.fixedPaise!=null);
  const [busy,lock]=useState(false);
  const [error,fail]=useState("");
  async function save(event){
    event.preventDefault();
    const form=new FormData(event.currentTarget);
    const amount=Math.round(Number(form.get("commission"))*100);
    const rateBps=fixed?0:amount;
    if(busy||!window.confirm("Set "+(fixed?money(amount):percent(rateBps))+" commission for new orders at "+b.name+" ("+b.code+")?"))return;
    lock(true);
    try{done((await request("/"+b.id,"PUT",{category:form.get("category"),rateBps,fixedPaise:fixed?amount:null,revision:b.revision})).message);}
    catch(err){fail(err.message);lock(false);}
  }
  return <form className="vd-terms" onSubmit={save}>
    <label>Business type<select required name="category" defaultValue={b.category||""}>
      <option value="">Select type</option>
      {Object.entries(vendorTypes).map(([k,v])=><option value={k} key={k}>{v}</option>)}
    </select></label>
    <label>Calculation<select value={fixed?"fixed":"percent"} onChange={e=>toggle(e.target.value==="fixed")}><option value="percent">Percentage</option><option value="fixed">Fixed per order</option></select></label><label>{fixed?"Fee (INR)":"Commission (%)"}<input key={String(fixed)} type="number" name="commission" required min="0" max={fixed?100000:100} step="0.01" defaultValue={fixed?(b.fixedPaise??0)/100:b.rateBps==null?"":b.rateBps/100}/></label>
    <button disabled={busy||!b.active}>Save terms</button>
    <small>Applies to future orders only. Calculated on item value after discounts, excluding service fees, tips and donations.</small>
    {error&&<p role="alert">{error}</p>}
  </form>;
}
function Directory({select,selected,navigateTab}){
  const {data,error}=useData("");
  const [q,search]=useState("");
  const rows=data?.branches.filter(b=>[b.name,b.city,b.code,vendorTypes[b.category]].join(" ").toLowerCase().includes(q.trim().toLowerCase()));
  return <aside>
    <input type="search" placeholder="Find store, city or type" aria-label="Find vendor" value={q} onChange={e=>search(e.target.value)}/>
    {error?<p role="alert">{error}</p>:!rows?<p>Loading vendors…</p>:!rows.length?<p>{q?"No matching stores.":"No partner stores yet."}</p>:
      <div className="vd-list">{rows.map(b=><button key={b.id} aria-pressed={b.id===selected} onClick={()=>select(b.id)}>
        <span>{b.name}</span><b>{percent(b.rateBps)}</b>
        <small>{b.code} · {b.city} · {vendorTypes[b.category]||"Select type"}</small>
      </button>)}</div>}
    <button className="vd-link" onClick={()=>navigateTab("store-admins")}>Stores, staff & delivery zones →</button>
  </aside>;
}
function Statement({id,owner,manage,done,before,move}){
  const {data,error}=useData("/"+id+(before?"?before="+before:""));
  const [picked,pick]=useState([]);
  const [busy,lock]=useState(false);
  const [failure,fail]=useState("");
  if(!data)return <p role="status">{error||"Loading records…"}</p>;
  const {branch:b,rows,next}=data;
  const total=rows.filter(r=>picked.includes(r.id)).reduce((sum,r)=>sum+r.due,0);
  async function record(event){
    event.preventDefault();
    const reference=new FormData(event.currentTarget).get("reference").trim();
    if(!total||busy||!window.confirm("Confirm you already paid "+money(total)+" to "+b.name+" ("+b.code+"). Reference "+reference+". This only records the payment."))return;
    lock(true);
    try{done((await request("/"+id+"/transfers","POST",{ids:picked,total,reference})).message);}
    catch(err){fail(err.message);lock(false);}
  }
  return <article>
    <div className="vd-title"><div><small>{b.code} · {b.city}</small><h3>{b.name}</h3></div>
      <span>{!b.active?"Inactive":b.enabled?"Delivery enabled":"Delivery off"}</span></div>
    {manage?<Terms branch={b} done={done}/>:<p>Current rate {b.fixedPaise!=null?money(b.fixedPaise):percent(b.rateBps)} · {vendorTypes[b.category]||"Partner"}</p>}
    <h4>Order statement</h4>
    <small>New partner orders only. Ready means delivered and paid by COD. Unpriced orders require separate review.</small>
    {!rows.length?<p>No recorded orders for this branch yet.</p>:<div className="vd-table"><table>
      <thead><tr><th>Order</th><th>Net items</th><th>Commission</th><th>Vendor share</th><th>Status</th></tr></thead>
      <tbody>{rows.map(r=><tr key={r.id}>
        <td><label>{owner&&!manage&&r.state==="Ready"&&<input type="checkbox" disabled={busy} checked={picked.includes(r.id)}
          onChange={e=>pick(e.target.checked?[...picked,r.id]:picked.filter(v=>v!==r.id))}/>}
          {r.number}</label><small>{new Date(r.createdAt).toLocaleDateString("en-IN")}</small></td>
        <td>{money(r.net)}</td><td>{money(r.commission)}<small>{r.fixedPaise!=null?money(r.fixedPaise):percent(r.rateBps)}</small></td>
        <td><strong>{money(r.due)}</strong></td><td>{r.state}{r.transfer&&<small>{r.transfer} · {new Date(r.recordedAt).toLocaleDateString("en-IN")}</small>}</td>
      </tr>)}</tbody>
    </table></div>}
    {owner&&!manage&&<form className="vd-terms" onSubmit={record}>
      <strong>{picked.length} selected · {money(total)}</strong>
      <label>External payment reference<input required name="reference" pattern="[A-Za-z0-9]{6,40}" placeholder="UTR or payment ID" disabled={!picked.length||busy}/></label>
      <button disabled={!total||busy}>Record payment</button>
      <small>Only record a completed transfer. This does not move money.</small>
      {failure&&<p role="alert">{failure}</p>}
    </form>}
    {before&&<button disabled={busy} onClick={()=>move("")}>Latest orders</button>}
    {next&&<button disabled={busy} onClick={()=>move(next)}>Older orders →</button>}
  </article>;
}
export default function VendorDesk({owner,manage,branchId,navigateTab,section,permissions,partner,franchise}){
  const [selected,select]=useState(owner?"":branchId);
  const [before,move]=useState("");
  const [version,refresh]=useState(0);
  const [notice,notify]=useState("");
  function reset(id,message=""){select(id);move("");notify(message);refresh(v=>v+1);}
  if(manage)return <VendorNetwork {...{section,permissions,partner,franchise}} owner={owner} branchId={branchId} navigateTab={navigateTab} request={request} Statement={Statement} Terms={Terms}/>;
  return <section className="vd">
    <div className="vd-title"><h2>{manage?"Vendor management":owner?"Vendor settlements":"My settlements"}</h2>
      <div><button className="vd-link" onClick={()=>reset(selected)}>Refresh</button>
      {manage&&<button onClick={()=>navigateTab("store-admins")}>Add partner store</button>}</div>
    </div>
    {notice&&<p role="status">{notice}</p>}
    <div className={owner?"vd-split":""}>
      {owner&&<Directory key={version} selected={selected} select={id=>{select(id);move("");notify("");}} navigateTab={navigateTab}/>}
      {selected?<Statement key={selected+before+version} id={selected} manage={manage} owner={owner} before={before} move={move} done={message=>reset(selected,message)}/>:
        <article><h3>{manage?"Set up a partner":"Choose a vendor"}</h3>
        {manage?<ol><li>Open Stores & branches and choose + Partner Store.</li><li>Select the business, store type and agreed commission.</li><li>Assign a store manager and complete Authenticator setup.</li><li>Set the delivery zone, product prices and stock.</li></ol>:<p>Select a branch to review orders and record completed external payments.</p>}</article>}
    </div>
  </section>;
}