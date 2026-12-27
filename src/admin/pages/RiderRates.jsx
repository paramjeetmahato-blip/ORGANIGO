import {useState,useEffect} from "react";
import API from "../../services/api";
import {getToken} from "../../utils/auth";

async function api(path,body){
  const token=getToken();
  const res=await fetch(API+"/api/rider-finance/"+path,{
    method:body?"PUT":"GET",cache:"no-store",signal:AbortSignal.timeout(15000),
    headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},
    body:body?JSON.stringify(body):undefined
  });
  const data=await res.json();
  if(token!==getToken())throw Error("Please sign in again.");
  if(!res.ok)throw Error(data.message||"Unable to save rates.");
  return data;
}
const fields=[
  ["basePaise","Base pay (INR)",1000],
  ["baseDistanceMeters","Included distance (metres)",100000],
  ["extraPerKmPaise","Extra per km (INR)",1000],
  ["perDropPaise","Bonus per delivery (INR)",1000],
  ["dailyTarget","Daily delivery target",500],
  ["targetBonusPaise","One-time target bonus (INR)",10000]
];
function Editor({store}){
  const [data,set]=useState(null);
  const [status,notify]=useState("");
  const [busy,lock]=useState(false);
  useEffect(()=>{
    let alive=true;
    api(store._id+"/rates").then(d=>{if(alive)set(d);}).catch(()=>{if(alive)notify("Unable to load rates. Refresh to retry.");});
    return ()=>{alive=false;};
  },[store]);
  async function save(event){
    event.preventDefault();
    if(busy)return;
    const form=new FormData(event.currentTarget);
    const rates={...data.rates};
    for(const [key] of fields)rates[key]=Math.round(Number(form.get(key))*(key.endsWith("Paise")?100:1));
    if(Boolean(rates.dailyTarget)!==Boolean(rates.targetBonusPaise))return notify("Enter both target and bonus, or set both to zero.");
    if(!window.confirm("Apply these rates to future verified deliveries at "+store.branchName+"?"))return;
    lock(true);notify("");
    try{
      set(await api(store._id+"/rates",{rates,revision:data.revision}));
      notify("Saved. New rates apply from the next verified delivery.");
    }catch(err){notify(err.message||"Refresh to verify rates.");}
    finally{lock(false);}
  }
  return <>{data?<form key={data.revision} className="care-rates" onSubmit={save}>
    {fields.map(([key,label,max])=><label key={key}>{label}
      <input required disabled={busy} type="number" name={key} min="0" max={max}
        step={key.endsWith("Paise")?"0.01":"1"} defaultValue={data.rates[key]/(key.endsWith("Paise")?100:1)}/>
    </label>)}
    <button disabled={busy} className="st-primary">{busy?"Saving…":"Save delivery rates"}</button>
  </form>:!status&&<p>Loading rates…</p>}<p role="status">{status}</p></>;
}

export default function RiderRates(){
  const [stores,set]=useState(null);
  const [id,select]=useState("");
  const [error,fail]=useState(false);
  useEffect(()=>{api("stores").then(d=>set(d.stores)).catch(()=>fail(true));},[]);
  const store=stores?.find(s=>s._id===id);
  return <section className="oc"><h2>Rider incentives</h2>
    <p>Choose a branch to set delivery pay. Riders keep 100% of customer tips.</p>
    {error?<p role="alert">Could not load branches. Refresh to retry.</p>:!stores?<p>Loading branches…</p>:!stores.length?<p>No active branches.</p>:
    <select aria-label="Branch" value={id} onChange={e=>select(e.target.value)}>
      <option value="">Choose a branch</option>
      {stores.map(s=><option key={s._id} value={s._id}>{s.branchName} · {s.branchCode}</option>)}
    </select>}
    {store&&<><div className="oc-history">The wallet receives a bonus on each verified delivery. The target bonus is paid once when a rider reaches the exact daily target at this branch. Counts reset at midnight IST. No back pay. Set both target fields to zero to disable.</div>
      <Editor key={id} store={store}/></>}
  </section>;
}