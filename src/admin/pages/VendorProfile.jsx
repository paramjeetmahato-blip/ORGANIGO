import {useState,useEffect} from "react";
import MapPicker from "../../components/Header/MapPicker";
const files=["registration","fssai","gstin"];
const upload=file=>new Promise((ok,no)=>{
  if(!file?.size)return ok(undefined);
  if(file.size>950000)return no(Error("Choose a file smaller than 950 KB."));
  const reader=new FileReader();
  reader.onload=()=>ok(reader.result);
  reader.onerror=()=>no(Error("Cannot read file."));
  reader.readAsDataURL(file);
});
function hours(f){
  return {open:f.get("open"),close:f.get("close"),holidays:f.getAll("day").map(Number),
    accept:f.has("accept"),closed:f.has("closed"),minutes:Number(f.get("minutes"))};
}
async function values(f){
  const profile={docs:{}};
  for(const key of ["owner","email","contact","description","other","pickup","account","holder","ifsc","cycle","agreement",...files])profile[key]=f.get(key);
  for(const key of files)profile.docs[key]={file:await upload(f.get(key+"File")),expiry:f.get(key+"Expiry")};
  for(const key of ["logo","photo","photo2"])profile[key]=await upload(f.get(key));
  return {profile,schedule:hours(f),latitude:Number(f.get("latitude")),longitude:Number(f.get("longitude")),radius:Number(f.get("radius"))};
}
function Hours({s={}}){
  return <fieldset><legend>Order acceptance · IST</legend>
    <label>Opens<input required type="time" name="open" defaultValue={s.open||"00:00"}/></label>
    <label>Closes<input required type="time" name="close" defaultValue={s.close||"00:00"}/></label>
    <small className="wide">Same opening and closing time means 24 hours. Select weekly holidays below.</small>
    <div className="wide vx-days">{["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map((d,i)=><label key={d}><input type="checkbox" name="day" value={i} defaultChecked={s.holidays?.includes(i)}/>{d}</label>)}</div>
    <label>Preparation (minutes)<input type="number" required min="0" max="720" name="minutes" defaultValue={s.minutes??15}/></label>
    <div><label><input type="checkbox" name="accept" defaultChecked={s.accept??true}/> Accept orders</label><br/>
    <label><input type="checkbox" name="closed" defaultChecked={s.closed}/> Temporarily closed</label></div>
  </fieldset>;
}
export function Wizard({children,save,busy,record={},initial={},edit=false}){
  const [step,go]=useState(0),[error,fail]=useState(""),[map,toggle]=useState(false);
  const [point,pin]=useState(record.location||{});
  const [reading,wait]=useState(false);
  const p=record.profile||{};
  const steps=["Business","Pickup","Documents","Terms"];
  const field=(name,title,props={})=><label key={name}>{title}<input name={name} defaultValue={p[name]||""} {...props}/></label>;
  async function submit(e){
    e.preventDefault();
    const form=e.currentTarget;
    for(const el of form.elements)if(el.willValidate&&!el.closest("[hidden]")&&!el.reportValidity())return;
    if(step<3){go(step+1);form.closest("dialog")?.scrollTo(0,0);return;}
    wait(true);fail("");
    try{
      const f=new FormData(form);
      const body=await values(f);
      for(const k of ["branchName","organizationId","branchCode","city","state","addressLine","pincode","phone","vendorCategory","managementMode"])body[k]=f.get(k);
      const fixed=f.get("feeType")==="fixed";
      body.commission=fixed?"0":f.get("fee");
      if(fixed)body.fixedPaise=Math.round(Number(f.get("fee"))*100);
      if(window.confirm("Save this vendor as a draft? It will not be published."))await save(body);
    }catch(err){fail(err.message);}finally{wait(false);}
  }
  return <form className="vn-form" noValidate onSubmit={submit}>
    <div className="vx-steps">{steps.map((name,i)=><span key={name} aria-current={step===i?"step":undefined}>{i+1}. {name}</span>)}</div>
    <div hidden={step!==0}>{children}
      <fieldset><legend>Business & owner</legend>
        {field("owner","Owner name",{required:true,defaultValue:p.owner||initial.owner})}
        {field("email","Email",{type:"email",required:true})}{field("contact","Authorized contact")}
        {field("other","Custom type (Other)")}{field("description","Business description",{maxLength:600})}
        {["logo","photo","photo2"].map((name,i)=><label key={name}>{["Logo","Photo 1","Photo 2"][i]}<input type="file" name={name} accept="image/jpeg,image/png"/></label>)}
      </fieldset>
    </div>
    <div hidden={step!==1}><fieldset><legend>Pickup & service area</legend>
      {field("pickup","Pickup entrance",{required:true})}
      {field("radius","Delivery radius (km)",{type:"number",step:"any",min:0.01,max:100,required:true,defaultValue:record.radius||5})}
      {["latitude","longitude"].map((k,i)=><label key={k}>{i?"Longitude":"Latitude"}<input type="number" name={k} required step="any" min={i?-180:-90} max={i?180:90} value={point[k]??""} onChange={e=>pin({...point,[k]:e.target.value})}/></label>)}
      <button type="button" onClick={()=>navigator.geolocation?.getCurrentPosition(r=>pin({latitude:r.coords.latitude,longitude:r.coords.longitude}),()=>fail("Location unavailable. Enter coordinates manually."))} disabled={!navigator.geolocation}>Use GPS</button>
      <button type="button" onClick={()=>toggle(!map)}>{map?"Hide map":"Choose on map"}</button>
    </fieldset>{map&&step===1&&<MapPicker latitude={Number(point.latitude)||undefined} longitude={Number(point.longitude)||undefined} onLocationChange={pin}/>}</div>
    <div hidden={step!==2}><small>Private documents · PDF, PNG or JPG under 950 KB each. Leave optional licences blank when not applicable.</small>
      {files.map((k,i)=><fieldset key={k}><legend>{["Business registration","FSSAI","GSTIN"][i]}</legend>
        {field(k,"Number")}{field(k+"Expiry","Expiry date",{type:"date",defaultValue:p.docs?.[k]?.expiry||""})}
        <label className="wide">{p.docs?.[k]?"Replace existing file":"Upload"}<input type="file" name={k+"File"} accept="application/pdf,image/png,image/jpeg"/></label>
      </fieldset>)}
    </div>
    <div hidden={step!==3}><fieldset><legend>Commercial agreement</legend>
      {!edit&&<><label>Commission<select name="feeType"><option value="percent">Percentage</option><option value="fixed">Fixed INR per order</option></select></label>
      {field("fee","Rate or amount",{type:"number",min:0,required:true,step:"0.01"})}</>}
      <label>Settlement cycle<select name="cycle" defaultValue={p.cycle||"Weekly"}>{["Daily","Weekly","Monthly"].map(v=><option key={v}>{v}</option>)}</select></label>
      <label>Agreement<select name="agreement" defaultValue={p.agreement||"Pending"}><option>Pending</option><option>Signed</option></select></label>
      {field("holder","Account holder")}{field("account","Bank account",{type:"password",autoComplete:"new-password",placeholder:p.last4?"Ending "+p.last4:"Account number"})}{field("ifsc","IFSC")}
    </fieldset><Hours s={record.schedule}/></div>
    {error&&<p role="alert">{error}</p>}
    {step>0&&<button type="button" className="vd-link" onClick={()=>go(step-1)}>Back</button>}
    <button disabled={busy||reading}>{step===3?"Save draft":"Continue"}</button>
  </form>;
}
export function Profile({row,request,owner,done,navigateTab,section,Terms,Statement,before,move}){
  const [data,set]=useState(null),[error,fail]=useState(""),[busy,lock]=useState(false),[edit,change]=useState(false);
  const path="/profile/"+row._id;
  useEffect(()=>{let active=true;request(path).then(r=>{if(active)set(r);}).catch(e=>{if(active)fail(e.message);});return ()=>{active=false;};},[path,request]);
  async function run(action,extra={}){
    if(busy)return;
    if(!["DOWNLOAD","PROFILE"].includes(action)&&!window.confirm("Confirm "+(extra.to||action.toLowerCase())+" for "+row.branchName+"?"))return;
    lock(true);fail("");
    try{
      const result=await request(path,"POST",{...extra,action,revision:data.revision});
      if(result.file){
        const link=document.createElement("a");
        link.href=result.file;link.download=extra.name+"."+result.file.split(";")[0].split("/")[1];link.click();
      }else done(result.message);
    }catch(e){fail(e.message);}finally{lock(false);}
  }
  if(!data)return <p role="status">{error||"Loading profile…"}</p>;
  const p=data.profile;
  if(edit)return <><button className="vd-link" onClick={()=>change(false)}>Cancel edit</button>
    <Wizard edit record={data} busy={busy} save={v=>run("PROFILE",v)}/>{error&&<p role="alert">{error}</p>}</>;
  return <section className="vx-profile">
    <strong>{data.status} · {row.vendorCode||row.branchCode}</strong>
    <p>{[p.owner,row.phone,p.email,p.contact].filter(Boolean).join(" · ")}</p>
    <p>{[row.address?.addressLine,row.address?.city,row.address?.pincode,p.pickup].filter(Boolean).join(", ")}</p>
    <p>{p.description}</p>
    {["logo","photo","photo2"].map(k=>p[k]&&<img src={p[k]} alt={k} key={k}/>)}
    {p.last4&&<p>{p.cycle} · {p.agreement} · Bank ending {p.last4}</p>}
    <div className="vx-actions">
      {owner&&["Draft","Inactive","Suspended"].includes(data.status)&&<button onClick={()=>change(true)}>Edit registration</button>}
      {data.actions.map(to=><button key={to} disabled={busy} onClick={()=>run("STATUS",{to})}>{to==="Pending Verification"?"Submit for verification":"Move to "+to}</button>)}
      {owner&&["Approved","Active"].includes(data.status)&&<button onClick={()=>navigateTab("store-admins","staff")}>Set up or assign admin</button>}
    </div>
    {data.verify&&<><h4>Document verification</h4>
      {!Object.keys(p.docs||{}).length&&<p>No documents submitted.</p>}
      {Object.entries(p.docs||{}).map(([name,d])=><div key={name} className="vx-actions">
        <span>{name.toUpperCase()} · {p[name]} · {d.expiry||"No expiry"} · {d.verified?"Verified":"Pending"}</span>
        <button disabled={busy} onClick={()=>run("DOWNLOAD",{name})}>Download</button>
        {!d.verified&&data.status==="Under Review"&&<button disabled={busy} onClick={()=>run("VERIFY",{name})}>Verify</button>}
      </div>)}</>}
    {data.edit&&<details><summary>Operating hours</summary><form className="vn-form" onSubmit={e=>{e.preventDefault();run("HOURS",{schedule:hours(new FormData(e.currentTarget))});}}>
      <Hours s={data.schedule}/><button disabled={busy}>Save hours</button></form></details>}
    {data.terms&&<Terms branch={data.terms} done={done}/>}
    {data.canRead&&<Statement key={row._id+before} id={row._id} owner={data.canRecord} done={done} before={before} move={move}/>}
    <details open={section==="vendorActivity"}><summary>Activity history</summary>
      {data.history.map(h=><p key={h._id}>{h.action||"Commission"} {h.to} · {new Date(h.createdAt).toLocaleString("en-IN")}<small>Actor {h.actor}</small></p>)}
      {!data.history.length&&<p>No activity yet.</p>}
    </details>
    {error&&<p role="alert">{error}</p>}
  </section>;
}
