import {useEffect,useState} from "react";
import {getToken} from "../../utils/auth";
import API from "../../services/api";
import "../../styles/admin/BrandManagement.css";

const groups = [
  ["Identity",{name:"Brand name",tagline:"Tagline",logo:"Logo",favicon:"Browser icon",primary:"Primary colour",secondary:"Accent colour"}],
  ["Website photos (clear to restore default)",{landingPhoto:"Landing page",loginPhoto:"Customer login",freshPhoto:"Fresh",foodPhoto:"Kitchen",marketPhoto:"Mart"}],
  ["Customer care",{phone:"Phone with country code",whatsapp:"WhatsApp with country code",email:"Support email",hours:"Working hours and time zone"}],
  ["Company and footer",{company:"Company information",footer:"Footer text",instagram:"Instagram",facebook:"Facebook",youtube:"YouTube"}]
];
async function request(path,body,method="PUT"){
  const res=await fetch(API+"/api/"+path,{
    method:body?method:"GET",cache:"no-store",
    headers:{Authorization:"Bearer "+getToken(),"Content-Type":"application/json"},
    body:body?JSON.stringify(body):undefined
  });
  const data=await res.json();
  if(!res.ok) throw new Error(data.message || "Request failed.");
  return data;
}

export default function BrandManagement(){
  const [draft,setDraft]=useState(null);
  const [history,setHistory]=useState([]);
  const [version,setVersion]=useState(0);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  useEffect(()=>{
    let active=true;
    Promise.all([request("branding"),request("branding/history")]).then(([current,log])=>{
      if(!active) return;
      setDraft(current.config);
      setVersion(current.version);
      setHistory(log.history);
    }).catch(()=>{if(active)setMessage("Cannot load branding. Check access and reload.");});
    return ()=>{active=false;};
  },[]);
  const change=(key,value)=>setDraft(prev=>({...prev,[key]:value}));
  async function upload(key,file){
    if(!file)return;
    if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>1500000){
      setMessage("Choose a PNG, JPEG or WebP under 1.5 MB.");return;
    }
    setBusy(true);
    setMessage("Uploading image...");
    try {
      const url=await new Promise((resolve,reject)=>{
        const reader=new FileReader();
        reader.onload=()=>resolve(reader.result);
        reader.onerror=()=>reject(new Error("File read failed."));
        reader.readAsDataURL(file);
      });
      const data=await request("cloud-images/upload",{images:[url]},"POST");
      change(key,data.image);
      setMessage("Image uploaded. Publish to apply.");
    }catch(e){setMessage(e.message);}
    finally{setBusy(false);}
  }
  async function publish(restore){
    if(busy || (restore!==undefined && !window.confirm("Restore version "+restore+" as a new revision? Unsaved edits will be lost."))) return;
    setBusy(true);setMessage("");
    try {
      const data=await request("branding",restore===undefined?{version,config:draft}:{version,restore});
      setDraft(data.config);setVersion(data.version);
      window.dispatchEvent(new Event("brandPublished"));
      setMessage("Published version "+data.version+".");
      try {setHistory((await request("branding/history")).history);}
      catch {setMessage("Published. Reload to see history.");}
    }catch(e){setMessage(e.message);}
    finally{setBusy(false);}
  }
  return <section className="brand-studio">
    <h1>Brand management</h1>
    <p>Customer website · {version?"Version "+version:"Default identity"}</p>
    <div role="status">{message}</div>
    {draft && <form onSubmit={e=>{e.preventDefault();publish();}}>
      <div>{groups.map(([title,fields])=><fieldset key={title} disabled={busy}>
        <legend>{title}</legend>
        {Object.entries(fields).map(([key,label])=>{
          const image=key.endsWith("Photo") || ["logo","favicon"].includes(key);
          const type=["primary","secondary"].includes(key)?"color":key==="email"?"email":["facebook","instagram","youtube"].includes(key)?"url":"text";
          return <div key={key}>
            <label>{label}
              {key==="company"?<textarea value={draft[key] ?? ""} maxLength={600} onChange={e=>change(key,e.target.value)}/>:
              <input type={type} value={draft[key] ?? ""} required={["name","tagline","logo","favicon","footer"].includes(key)}
                maxLength={image?1024:key==="name"?48:["hours","tagline"].includes(key)?120:240}
                onChange={e=>change(key,e.target.value)}/>}
            </label>
            {image && <input aria-label={"Upload "+label} type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>upload(key,e.target.files[0])}/>}
          </div>;
        })}
      </fieldset>)}</div>
      <aside>
        <article style={{borderTop:"5px solid "+draft.secondary}}>
          <small>PREVIEW</small>
          {[/^https:\/\/res\.cloudinary\.com\//.test(draft.logo),draft.logo==="/organigo-final.png"].some(Boolean) && <img src={draft.logo} alt="Preview"/>}
          <h2 style={{color:draft.primary}}>{draft.name}</h2>
          <p>{draft.tagline}</p>
          <button disabled={busy}>Publish changes</button>
        </article>
        <article>
          <h2>Version history</h2>
          {history.map(item=><div key={item._id}>
            <strong>v{item._id} · {item.config.name}</strong>
            <small>{new Date(item.createdAt).toLocaleString()} · {item.actor}</small>
            {item.restoredFrom!=null && <small>Restored v{item.restoredFrom}</small>}
            {item._id!==version && <button type="button" disabled={busy} onClick={()=>publish(item._id)}>Restore v{item._id}</button>}
          </div>)}
          {version>0 && <button type="button" disabled={busy} onClick={()=>publish(0)}>Restore defaults</button>}
        </article>
      </aside>
    </form>}
  </section>;
}
