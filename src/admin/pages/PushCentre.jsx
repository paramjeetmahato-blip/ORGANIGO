import {useEffect,useState,useCallback,useRef} from "react";
import {pushApi} from "../../services/webPush";
import "../../components/notifications/permissions.css";

export default function PushCentre({owner,stores=[]}){
 const assigned=(stores||[]).filter(s=>s.branchType==="OWN"&&s.permissions?.includes("SEND_PUSH"));
 const [branch,choose]=useState(owner?"":assigned[0]?._id||"");
 const [data,set]=useState(null),[note,say]=useState(""),[busy,lock]=useState(false);
 const [form,edit]=useState({title:"",message:"",image:"",url:"/shop",topic:"offers",audience:"eligible",customer:"",due:""});
 const id=useRef(null);
 const suffix=branch.startsWith("city:")?"?city="+encodeURIComponent(branch.slice(5)):branch?"?branch="+encodeURIComponent(branch):"";
 const load=useCallback(()=>pushApi("/campaigns"+suffix),[suffix]);
 useEffect(()=>{
   let mounted=true;
   function reload(){load().then(r=>{if(mounted)set(r)}).catch(e=>{if(mounted)say(e.message)})}
   reload();
   const timer=setInterval(reload,60000);
   return ()=>{mounted=false;clearInterval(timer)};
 },[load]);
 function field(name){
   return {value:form[name],onChange:e=>{id.current=null;edit({...form,[name]:e.target.value})}};
 }
 async function perform(fn){
   lock(true);say("");
   try{await fn();set(await load())}catch(e){say(e.message)}finally{lock(false)}
 }
 function send(e){
   e.preventDefault();
   if(!data?.enabled||!window.confirm((form.due?"Schedule":"Send")+" to "+form.audience+" • "+(branch?data.city+(data.scope==="city"?" entire city":" selected branch"):"ALL ORGANIGO locations")+"? Confirm consent category and no personal data."))return;
   id.current??=crypto.randomUUID();
   perform(async()=>{
     await pushApi("/campaigns"+suffix,{...form,confirm:true,requestId:id.current,due:form.due?new Date(form.due).toISOString():undefined});
     say("Queued for dispatch.");edit({...form,title:"",message:"",due:""});id.current=null;
   });
 }
 const preview=/^\/categories\/[\w-]+\.(webp|jpg|png)$/i.test(form.image)?form.image:undefined;
 return <section className="og-centre">
   <h2>Notification Centre</h2>
   <label>Business scope<select disabled={busy} value={branch} onChange={e=>{set(old=>({branches:old?.branches,campaigns:[]}));id.current=null;choose(e.target.value)}}>
     {owner&&<option value="">All locations · Super Admin</option>}
     {owner&&Array.from(new Set(data?.branches?.map(s=>s.address?.city).filter(Boolean))).map(city=><option key={city} value={"city:"+city}>City · {city}</option>)}
     {(owner?data?.branches||[]:assigned).map(s=><option key={s._id} value={s._id}>{s.branchName}</option>)}
   </select></label>
   <p>{data?.city} · Audience based on delivered orders or active subscriptions. Consent checked at dispatch.</p>
   {!data?.enabled&&<p>Campaign dispatch unavailable. Local preview only.</p>}
   <form onSubmit={send}>
     <label>Title<input required maxLength={70} {...field("title")}/></label>
     <label>Message<textarea required maxLength={180} {...field("message")}/></label>
     <label>Optional image<input placeholder="/categories/example.webp" {...field("image")}/></label>
     <label>Destination<select {...field("url")}>{["/shop","/fresh","/mart","/kitchen","/kitchen?view=own","/kitchen?view=restaurants","/my-orders","/account"].map(v=><option key={v}>{v}</option>)}</select></label>
     <label>Required consent<select {...field("topic")}><option value="offers">Offers</option><option value="products">New arrivals</option><option value="canteen">Menu alerts</option></select></label>
     <label>Audience<select {...field("audience")}>{["eligible","customer","Harvest","Feast","Mart","canteen","restaurant","grocery","subscription"].map(v=><option key={v}>{v}</option>)}</select></label>
     {form.audience==="customer"&&<label>Customer ID<input required pattern="[a-fA-F0-9]{24}" {...field("customer")}/></label>}
     <label>Schedule (local time, optional)<input type="datetime-local" {...field("due")}/></label>
     <article><small>ORGANIGO · Preview</small><h3>{form.title}</h3>{form.message}{preview&&<img style={{width:"100%"}} src={preview} alt=""/>}</article>
     <button type="button" disabled={busy} onClick={()=>perform(async()=>{
       if(!window.Notification||await Notification.requestPermission()!=="granted")throw Error("Browser notifications unavailable.");
       const opts={body:form.message,image:preview,icon:"/og-192.png"};
       const reg=await navigator.serviceWorker?.getRegistration("/");
       if(reg?.active)await reg.showNotification("Test · "+form.title,opts);
       else new Notification("Test · "+form.title,opts);
       say("Local test only. No customer contacted.");
     })}>Test on this browser</button>
     <button type="submit" disabled={busy||!data?.enabled}>{form.due?"Schedule notification":"Send now"}</button>
   </form>
   <p role="status">{note}</p>
   <h3>Scheduled & history</h3>
   <small>Latest 50 · Accepted means received by Firebase. Device display is unverified.</small>
   {data?.campaigns.map(c=><article key={c._id}><strong>{c.title} · {c.state}</strong>
     <div>{new Date(c.due).toLocaleString()} · {c.audience} · {c.topic}</div>
     {c.reason}{c.report.map(r=><div key={r.status+r.reason}>{r.status} {r.count} {r.reason}</div>)}
     {c.state==="scheduled"&&<button disabled={busy} onClick={()=>window.confirm("Cancel scheduled notification?")&&perform(()=>pushApi("/campaigns/"+c._id+"/cancel"+suffix,{}))}>Cancel</button>}
   </article>)}
 </section>
}
