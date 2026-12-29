import {device} from "../../utils/pushDisconnect";
import {startGps} from "../Header/getAccurateLocation";
import {useEffect,useRef,useState} from "react";
import {useNavigate} from "react-router-dom";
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
 const dialog=useRef(null);
 const navigate=useNavigate();
 useEffect(()=>{
   let timer,version=0;
   function check(){
     clearTimeout(timer);
     const v=++version;timer=setTimeout(async()=>{
       if(located()){
         const offer=!landing&&!asked("push")&&await canOffer();
         if(v===version)setStep(offer&&!asked("push")?"push":"");
       }else if(!asked("location"))setStep("location");
     },getToken()?1500:550);
   }
   check();
   const events=["organigoSelectedAddressUpdated","organigoLocationUpdated","organigoAuthChanged"];
   events.forEach(e=>window.addEventListener(e,check));
   return ()=>{version++;clearTimeout(timer);events.forEach(e=>window.removeEventListener(e,check))};
 },[landing]);
 useEffect(()=>{
   if(step!=="location")return;
   const el=dialog.current;
   el.showModal();
   return ()=>el.close();
 },[step]);
 function dismiss(){remember(step);setStep("");setMessage("")}
 function choose(gps){
   dismiss();
   if(landing&&gps)startGps();
   if(landing)navigate("/shop",{state:{requestLocation:gps?"gps":"manual"}});
   else window.dispatchEvent(new Event(gps?"organigoRequestGPS":"organigoChooseDelivery"));
 }
 if(!step)return device()?.owner==="guest"?<button className="og-guest-stop" onClick={()=>{void disableDevice();setMessage("Off")}}>Stop new product alerts</button>:null;
 const gps=step==="location";
 if(!gps)return <aside className="og-push-offer" aria-labelledby="og-permission-title">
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
 return <dialog className="og-permission" ref={dialog} aria-labelledby="og-permission-title" onCancel={dismiss}>
   <div className="og-permission-brand"><svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M20 10Q20 15 12 22Q4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg> ORGANIGO</div>
   <h2 id="og-permission-title">Where should we deliver?</h2>
   <p>See nearby stores, restaurants and delivery availability. We check your location once. You can also enter your address.</p>
   <button className="og-allow" onClick={()=>choose(true)}>Allow Current Location</button>
   <button onClick={()=>choose(false)}>Enter Location Manually</button>
   <button onClick={dismiss}>Continue browsing</button>
 </dialog>
}
