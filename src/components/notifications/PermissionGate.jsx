import {device} from "../../utils/pushDisconnect";
import {useEffect,useState} from "react";
import {readLocation} from "../../utils/customerLocation";
import {getToken} from "../../utils/auth";
import {canOffer, enable, disableDevice} from "../../services/webPush";
import "./permissions.css";

function located(){
 const p=readLocation();
 return Number.isFinite(p?.latitude)&&Number.isFinite(p?.longitude);
}
const seen=new Set();
function asked(k){
 try{return seen.has(k)||localStorage.getItem("og.ask."+k)==="1"}catch{return seen.has(k)}
}
function remember(k){
 seen.add(k);
 try{localStorage.setItem("og.ask."+k,"1")}catch{/* per-page fallback */}
}
export default function PermissionGate({landing=false}){
 const [step,setStep]=useState("");
 const [message,setMessage]=useState("");
 useEffect(()=>{
   if(landing)return; // Keep the guest opt-out available without asking for permissions.
   let timer,version=0;
   function check(){
     clearTimeout(timer);
     const v=++version;timer=setTimeout(async()=>{
       if(located()){
         const offer=!asked("push")&&await canOffer();
         if(v===version)setStep(offer&&!asked("push")?"push":"");
       }else setStep("");
     },getToken()?1500:550);
   }
   check();
   const events=["organigoSelectedAddressUpdated","organigoLocationUpdated","organigoAuthChanged"];
   events.forEach(e=>window.addEventListener(e,check));
   return ()=>{version++;clearTimeout(timer);events.forEach(e=>window.removeEventListener(e,check))};
 },[landing]);
 function dismiss(){remember("push");setStep("");setMessage("")}
 if(!step)return device()?.owner==="guest"?<button className="og-guest-stop" onClick={()=>{void disableDevice();setMessage("Off")}}>Stop new product alerts</button>:null;
 return <aside className="og-push-offer" aria-labelledby="og-permission-title">
   <div className="og-push-offer-copy">
     <svg width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M4 17h16l-2-4V9A6 6 0 0 0 6 9v4zM10 20q2 3 4 0"/></svg>
     <div><h2 id="og-permission-title">Stay updated</h2>
       <p>{getToken()?"Get order and delivery updates directly on this device. Promotional alerts are optional.":"Get new product alerts on this browser if you choose to enable them."}</p></div>
   </div>
   {message?<p role="status">{message}</p>:<div className="og-push-offer-actions">
     <button className="og-allow" onClick={async e=>{
       remember("push");e.currentTarget.disabled=true;
       try{await enable();dismiss()}catch(err){setMessage(err.message)}
     }}>Enable notifications</button>
     <button onClick={dismiss}>Maybe later</button>
   </div>}
   {message&&<button onClick={dismiss}>Close</button>}
 </aside>;
}
