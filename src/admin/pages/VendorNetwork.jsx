import {Wizard,Profile} from "./VendorProfile";
import {useEffect,useRef,useState} from "react";
import {vendorTypes} from "../utils/vendorTypes.mjs";

const place=b=>[b.address?.city,b.address?.state].filter(Boolean).join(", ");
const norm=s=>s.trim().replace(/\s+/g," ").toLowerCase();
const label=b=>b.branchName+" / "+b.branchCode+(b.branchType==="OWN"?" (Own)":"");
const status=b=>!b.isActive?"Inactive":b.marketplaceEnabled?"Zone enabled":"Zone off";
function OfficeOptions({offices}){
  return offices.map(o=><option key={o._id} value={o._id}>{label(o)} / {place(o)}</option>);
}
function CategoryOptions(){
  return Object.entries(vendorTypes).map(([k,v])=><option key={k} value={k}>{v}</option>);
}
function Drawer({title,close,children,busy}){
  const ref=useRef(null);
  useEffect(()=>{const dialog=ref.current;dialog.showModal();return ()=>dialog.close();},[]);
  return <dialog className="vn-drawer" ref={ref} aria-label={title} onCancel={e=>{e.preventDefault();if(!busy)close();}}>
    <header><h3>{title}</h3><button className="vd-link" disabled={busy} aria-label="Close" onClick={close}>&times;</button></header>
    {children}
  </dialog>;
}
function Form({owner,data,initial,branchId,busy,submit}){
  const [office,set]=useState(initial.franchiseId||(!owner&&branchId)||"");
  const branch=data.offices.find(o=>o._id===office);
  const fields=<>    <fieldset disabled={busy}>
      <legend>Location & ownership</legend>
      {owner?<label className="wide">Managed by<select value={office} disabled={!!initial._id} onChange={e=>set(e.target.value)}>
        <option value="">Direct / ORGANIGO</option><OfficeOptions offices={data.offices.filter(o=>o.isActive)}/>
      </select></label>:<strong className="wide">{branch?.branchName}</strong>}
      {["city","state"].map(key=><label key={key}>{key==="city"?"City":"State"}<input key={office} name={key} required minLength={2} maxLength={60} readOnly={!!branch} defaultValue={branch?.address?.[key]||initial[key]||""}/></label>)}
      {owner&&<label className="wide">Business<select name="organizationId" required defaultValue="new"><option value="new">Create a new business</option>
        {data.organizations.map(o=><option value={o._id} key={o._id}>{o.businessName} / {o.organizationCode}</option>)}</select></label>}
    </fieldset>
    <fieldset disabled={busy}>
      <legend>Store details</legend>
      <label className="wide">Vendor name<input required name="branchName" defaultValue={initial.branchName} maxLength={90} minLength={2}/></label>
      <label>Category<select name="vendorCategory" required defaultValue={initial.vendorCategory||""}><option value="">Select type</option><CategoryOptions/></select></label>
      <label>Mobile<input type="tel" inputMode="numeric" name="phone" pattern="[6-9][0-9]{9}" defaultValue={initial.phone} placeholder="10 digits" required/></label>
      <label className="wide">Street and locality<input required name="addressLine" defaultValue={initial.addressLine} minLength={2} maxLength={90}/></label>
      <label>PIN code<input name="pincode" inputMode="numeric" pattern="[1-9][0-9]{5}" defaultValue={initial.pincode} required/></label>
      {owner&&<>
        <label>Store code<input required name="branchCode" pattern="[a-zA-Z0-9_\-]{2,30}" placeholder="e.g. CHA-101"/></label>

        <label>Staff setup<select name="managementMode"><option value="TEAM">Team</option><option value="SINGLE_PERSON">Single person</option><option value="DEPARTMENT">Departments</option></select></label>
      </>}
    </fieldset>
</>;
  if(owner)return <Wizard initial={initial} busy={busy} save={body=>submit("/create","POST",{...body,branchType:"PARTNER",franchiseId:office,applicationId:initial._id})}>{fields}</Wizard>;
  return <form className="vn-form" onSubmit={e=>{e.preventDefault();submit("/applications","POST",{...Object.fromEntries(new FormData(e.currentTarget)),franchiseId:branchId});}}>
    {fields}<button disabled={busy}>Submit for approval</button></form>;
}

export default function VendorNetwork({owner,section,permissions=[],partner,franchise,branchId,navigateTab,request,Statement,Terms}){
  const [data,set]=useState(null);
  const [query,search]=useState("");
  const [city,choose]=useState("");
  const [office,filter]=useState("");
  const [type,category]=useState("");
  const canAdd=owner||(!partner&&(permissions.includes("VENDOR_CREATE")||franchise&&permissions.includes("MANAGE_VENDORS")));
  const [page,paginate]=useState(0);
  const [tab,show]=useState(({vendorPending:"Pending",vendorDocuments:"Under Review",vendorSuspended:"Suspended"})[section]||"All");
  const [panel,open]=useState(()=>owner&&(section==="vendorAdd"||new URLSearchParams(window.location.search).get("add")==="1")?{form:true,row:{}}:null);
  const [busy,lock]=useState(false);
  const [notice,inform]=useState("");
  const [error,fail]=useState("");
  const [version,refresh]=useState(0);
  const [before,move]=useState("");
  useEffect(()=>{
    let live=true;
    request("/network"+(owner?"":"?branch="+encodeURIComponent(branchId))).then(d=>{if(live)set(d);})
      .catch(err=>{if(live)fail(err.message);});
    return ()=>{live=false;};
  },[version,owner,branchId,request]);
  function reset(message=""){
    open(null);inform(message);fail("");move("");set(null);refresh(v=>v+1);
  }
  async function submit(path,method,body){
    if(busy)return;
    lock(true);fail("");
    try{const r=await request(path,method,body);reset(r.message);}
    catch(err){fail(err.message);}
    finally{lock(false);}
  }
  const offices=data?.offices||[];
  const names=new Map(offices.map(b=>[b._id,label(b)]));
  const all=data?.branches||[];
  const pending=data?.applications||[];
  const cities=[...new Map([...all,...offices].map(b=>[norm(place(b)),place(b)]).filter(([k])=>k)).entries()];
  const matches=b=>(!city||norm(place(b))===city)&&(!office||(b.franchiseId||"direct")===office)&&
    (!type||type===b.vendorCategory)&&norm([b.branchName,b.phone,b.vendorCode,b.branchCode,place(b)].join(" ")).includes(norm(query));
  const list=all.filter(matches);
  const requests=pending.map(b=>({...b,address:{city:b.city,state:b.state}})).filter(matches);
  const stage=b=>b.vendorStatus||"Active";
  const queue=[...requests,...list.filter(b=>["Draft","Pending Verification","Under Review","Approved"].includes(stage(b)))];
  const rows=tab==="Requests"?requests:tab==="Pending"?queue:list.filter(b=>tab==="All"||stage(b)===tab);
  const index=Math.min(page,Math.max(0,Math.ceil(rows.length/15)-1));
  const current=panel?.row;
  const add=()=>open({form:true,row:{city:cities.find(([k])=>k===city)?.[1].split(", ")[0],state:cities.find(([k])=>k===city)?.[1].split(", ")[1],franchiseId:owner?(office==="direct"?"":office):branchId,vendorCategory:type}});
  return <section className="vd vn">
    <div className="vd-title"><div><small>{owner?"Business management":offices[0]?.branchName}</small><h2>{owner?({vendorOverview:"Vendor overview",vendorPending:"Pending approvals",vendorDocuments:"Document verification",vendorDetails:"Vendor details",vendorRates:"Commission settings",vendorActivity:"Vendor activity history",vendorSuspended:"Suspended vendors",vendorAdd:"Add vendor"})[section]||"All vendors":partner?"My business":"Local vendors"}</h2></div>
      <div>{owner&&<button className="vd-link" onClick={()=>navigateTab("store-admins","staff")}>Franchises & staff</button>}
        {canAdd&&<button onClick={add} disabled={!data}>+ {owner?"Add vendor":"Request vendor"}</button>}</div></div>
    {notice&&<p role="status">{notice}</p>}
    {error&&!panel&&<p role="alert">{error} <button onClick={()=>reset()}>Retry</button></p>}
    {!data&&!error&&<p role="status">Loading vendors…</p>}
    {data&&<>
      <nav className="vn-tabs" aria-label="Vendor status">
        {["All","Active","Pending","Suspended","Requests"].map(k=>
          <button key={k} aria-pressed={tab===k} onClick={()=>{show(k);paginate(0);}}>{k}<b>{k==="Requests"?requests.length:k==="Pending"?queue.length:k==="All"?list.length:list.filter(b=>stage(b)===k).length}</b></button>)}
      </nav>
      <article>
        <div className="vn-filter">
          <select value={tab} onChange={e=>{show(e.target.value);paginate(0);}} aria-label="Status">{["All","Pending","Draft","Pending Verification","Under Review","Approved","Active","Rejected","Inactive","Suspended","Requests"].map(t=><option key={t}>{t}</option>)}</select>
          <input type="search" aria-label="Find vendor" placeholder="Name, phone or code" value={query} onChange={e=>search(e.target.value)}/>
          {owner&&<><select aria-label="City" value={city} onChange={e=>{choose(e.target.value);filter("");}}><option value="">All cities</option>{cities.map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
          <select aria-label="Franchise" value={office} onChange={e=>filter(e.target.value)}><option value="">All franchises & direct</option><option value="direct">Direct / ORGANIGO</option>
            <OfficeOptions offices={offices.filter(o=>!city||city===norm(place(o)))}/></select></>}
          <select aria-label="Vendor category" value={type} onChange={e=>category(e.target.value)}><option value="">All categories</option><CategoryOptions/></select>
          <button className="vd-link" onClick={()=>{choose("");filter("");search("");category("");show("All");}}>Clear</button>
        </div>
        {!rows.length&&<div className="vn-empty"><h3>{tab==="Requests"?"No pending requests":"No matching vendors"}</h3><p>{owner?"Add a vendor directly or assign it to a local franchise.":"Send the store details for approval."}</p>{canAdd&&<button onClick={add}>{owner?"Add vendor":"Request vendor"}</button>}</div>}
        {rows.slice(index*15,index*15+15).map(b=><div className="vn-row" key={b._id}>
          <div><strong>{b.branchName}</strong><small>{vendorTypes[b.vendorCategory]||"Partner"} / {b.branchCode||"Application"}</small></div>
          <div>{place(b)}<small>{b.franchiseId?names.get(b.franchiseId)||"Unavailable franchise":"Direct / ORGANIGO"}</small></div>
          <a href={"tel:"+b.phone}>{b.phone||"/"}</a>
          <div><b className="vx-stage">{b.status||stage(b)}</b>{!b.status&&<small>{status(b)}</small>}{owner&&!b.status&&<small>{b.fixedPaise!=null?"INR "+b.fixedPaise/100:b.commissionBps==null?"Rate not set":b.commissionBps/100+"% commission"}</small>}</div>
          {owner||(!b.status&&permissions.includes("VENDOR_VIEW"))?<button className="vd-link" onClick={()=>open({form:!!b.status,row:b})}>{b.status?"Review":"Manage"} &rarr;</button>:<small>{b.addressLine||b.address?.addressLine}</small>}
        </div>)}
        {rows.length>15&&<div className="vx-actions"><button disabled={!index} onClick={()=>paginate(index-1)}>Previous</button> Page {index+1} of {Math.ceil(rows.length/15)} <button disabled={(index+1)*15>=rows.length} onClick={()=>paginate(index+1)}>Next</button></div>}
      </article>
    </>}
    {data&&panel&&<Drawer title={panel.form?(current._id?"Review application":owner?"Add vendor":"Request vendor"):current.branchName} busy={busy} close={()=>{open(null);fail("");move("");}}>
      {panel.form?<><Form {...{owner,data,branchId,busy,submit}} initial={current}/>
        {current._id&&<button className="vd-link" disabled={busy} onClick={()=>{if(window.confirm("Reject this request?"))submit("/applications/"+current._id+"/reject","POST",{});}}>Reject request</button>}</>:
        <><Profile row={current} {...{request,owner,navigateTab,section,Terms,Statement,before,move}} done={reset}/>
        {owner&&<form className="vn-assign" onSubmit={e=>{
          e.preventDefault();
          const franchiseId=new FormData(e.currentTarget).get("office")||null;
          if(window.confirm("Move "+current.branchName+" to "+(names.get(franchiseId)||"direct management")+"?"))submit("/network/"+current._id,"PUT",{franchiseId,previous:current.franchiseId||null});
        }}><label>Managed by / {place(current)}<select name="office" defaultValue={current.franchiseId||""}><option value="">Direct / ORGANIGO</option>
          <OfficeOptions offices={offices.filter(o=>o._id===current.franchiseId||(o.isActive&&norm(place(o))===norm(place(current))))}/></select></label>
          <button disabled={busy}>Save assignment</button></form>}
          {owner&&<Statement id={current._id} owner manage done={reset} before={before} move={move}/>}</>}
      {error&&<p role="alert">{error}</p>}
    </Drawer>}
  </section>;
}