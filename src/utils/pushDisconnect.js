import API from "../services/api.js";
export const endpoint=API+"/api/notifications/push";
let bindingCleanup=Promise.resolve();
export const waitForBindingCleanup=()=>bindingCleanup;
export function device(){
 try{return JSON.parse(localStorage.getItem("og.device"))}catch{return null}
}
export function flushUnbind(){
 try{
   const pending=localStorage.getItem("og.unbind");
   if(!pending)return;
   fetch(endpoint+"/unbind",{method:"POST",keepalive:true,headers:{"Content-Type":"application/json"},body:pending}).then(r=>{
     if(r.ok&&localStorage.getItem("og.unbind")===pending)localStorage.removeItem("og.unbind");
   }).catch(()=>{});
 }catch{/* Some private windows block storage. */}
}
export function disconnect(){
 const d=device();
 if(!d)return bindingCleanup;
 try{localStorage.removeItem("og.device");localStorage.setItem("og.unbind",JSON.stringify({installation:d.installation,marker:d.marker}))}catch{/* best effort */}
 bindingCleanup=Promise.resolve(window.caches?.delete("og-consent")).catch(()=>{});
 navigator.serviceWorker?.getRegistration("/").then(async r=>{
   if(r?.active?.scriptURL===location.origin+"/organigo-push.js")
     for(const n of await r.getNotifications())n.close();
 }).catch(()=>{});
 flushUnbind();
 return bindingCleanup;
}
