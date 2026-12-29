import {useEffect,useRef,useState} from "react";
import {device} from "../../utils/pushDisconnect";
import {getToken} from "../../utils/auth";
import {pushApi,canOffer,enable,disableDevice} from "../../services/webPush";
import "./permissions.css";

const promoKeys=["offers","products","canteen"];
export default function PushSettings(){
 const [prefs,setPrefs]=useState(null);
 const [ready,setReady]=useState(false);
 const [bound,setBound]=useState(()=>Boolean(device()));
 const [note,setNote]=useState("");
 const [busy,setBusy]=useState(false);
 const [failed,setFailed]=useState(false);
 const [retry,setRetry]=useState(0);
 const checkbox=useRef(null);
 const mounted=useRef(false);
 const all=Boolean(prefs&&promoKeys.every(key=>prefs[key]));
 const any=Boolean(prefs&&promoKeys.some(key=>prefs[key]));
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[]);
 useEffect(()=>{
   let live=true;
   const token=getToken();
   canOffer().then(value=>{if(live&&getToken()===token)setReady(value)});
   pushApi("/preferences").then(r=>{
     if(live&&getToken()===token){setPrefs(r.preferences);setFailed(false)}
   }).catch(()=>{if(live&&getToken()===token)setFailed(true)});
   return()=>{live=false}
 },[retry]);
 useEffect(()=>{if(checkbox.current)checkbox.current.indeterminate=any&&!all},[any,all]);
 async function updatePromotions(enabled){
   if(busy||!prefs)return;
   const token=getToken();
   setBusy(true);setNote("");
   try{
     const result=await pushApi("/preferences/promotions",{enabled},"PATCH");
     if(mounted.current&&getToken()===token){
       setPrefs(previous=>({...previous,...result.promotions}));
       setNote(enabled?"Promotional alerts allowed.":"Promotional alerts turned off.");
     }
   }catch{if(mounted.current&&getToken()===token)setNote("Could not save. Please try again.")}
   finally{if(mounted.current&&getToken()===token)setBusy(false)}
 }
 async function changeDevice(){
   if(busy)return;
   const token=getToken();
   setBusy(true);setNote("");
   try{
     if(bound)await disableDevice();
     else await enable();
     const available=await canOffer();
     if(mounted.current&&getToken()===token){setBound(Boolean(device()));setReady(available);setNote(bound?"Device alerts turned off.":"Device alerts enabled.")}
   }catch(error){if(mounted.current&&getToken()===token)setNote(error.message)}
   finally{if(mounted.current&&getToken()===token)setBusy(false)}
 }
 return <section className="og-privacy-push" aria-label="Communication preferences">
   <h2>Communication preferences</h2>
   <div className="og-privacy-pref">
     <label className="og-promo-label">
       <span><strong>Promotional notifications</strong><small>Offers, fresh arrivals and menu announcements. Order updates are separate.</small></span>
       <input ref={checkbox} type="checkbox" checked={any} disabled={busy||!prefs} onChange={e=>updatePromotions(e.target.checked)}/>
     </label>
     {prefs&&any&&!all&&<p>Some earlier promotional choices are enabled. Turn off to stop all promotions.</p>}
     {!prefs&&(failed?<button type="button" className="og-push-action" onClick={()=>setRetry(n=>n+1)}>Retry preferences</button>:<p role="status">Loading preference…</p>)}
   </div>
   {(bound||ready)&&<button type="button" className="og-push-action" disabled={busy} onClick={changeDevice}>{bound?"Turn off device alerts":"Enable device alerts"}</button>}
   {note&&<p role="status">{note}</p>}
 </section>
}
