import {useEffect,useState} from "react";
import {device,disconnect} from "../../utils/pushDisconnect";
import {pushApi,canOffer,enable,supported} from "../../services/webPush";
import "./permissions.css";
const labels={orders:"Order & delivery updates",subscriptions:"Subscription reminders",offers:"Promotional offers",products:"New product announcements",canteen:"Canteen menu updates"};
export default function PushSettings(){
 const [prefs,set]=useState(null),[ready,show]=useState(false),[note,say]=useState(""),[busy,lock]=useState(false);
 useEffect(()=>{
   canOffer().then(show);
   pushApi("/preferences").then(r=>set(r.preferences)).catch(e=>say(e.message));
 },[]);
 async function run(action){
   lock(true);
   try{await action();say("Saved");show(await canOffer())}catch(e){say(e.message)}finally{lock(false)}
 }
 return <section className="og-settings">
   <h3>Notifications</h3>
   {device()?<button disabled={busy} onClick={()=>run(disconnect)}>Stop on this browser</button>:ready?<button disabled={busy} onClick={()=>run(enable)}>Enable Notifications</button>:<p>{supported()?"Push is unavailable or turned off. Check Site settings → Notifications.":"On iPhone or iPad (iOS 16.4+), use Safari → Share → Add to Home Screen, then open the icon. Other browsers need web push support."}</p>}
   <small>Change browser access under Site settings → Notifications. Your choices below apply across devices.</small>
   {prefs&&Object.entries(labels).map(([k,label])=><label key={k}><input type="checkbox" checked={prefs[k]} disabled={busy} onChange={e=>{
     const next={...prefs,[k]:e.target.checked};
     run(async()=>{await pushApi("/preferences",next,"PUT");set(next)});
   }}/>{label}</label>)}
   <span role="status">{note}</span>
 </section>
}
