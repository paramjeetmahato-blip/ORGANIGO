import {getToken,getUser} from "../utils/auth";
import {endpoint,device,disconnect,flushUnbind,waitForBindingCleanup} from "../utils/pushDisconnect";
const env=import.meta.env;
const config={apiKey:env.VITE_FIREBASE_API_KEY,projectId:env.VITE_FIREBASE_PROJECT_ID,appId:env.VITE_FIREBASE_APP_ID,messagingSenderId:env.VITE_FIREBASE_MESSAGING_SENDER_ID};
const vapidKey=env.VITE_FIREBASE_VAPID_KEY;
export async function pushApi(path,body,method=body?"POST":"GET"){
 const token=getToken();
 const res=await fetch(endpoint+path,{method,headers:{...(token?{Authorization:"Bearer "+token}:{}),...(body?{"Content-Type":"application/json"}:{})},body:body?JSON.stringify(body):undefined});
 if(!res.ok)throw Object.assign(Error("Notification request failed ("+res.status+"). Check access and settings."),{status:res.status});
 return res.json();
}
export function supported(){
 return window.isSecureContext&&"Notification" in window&&"serviceWorker" in navigator&&"PushManager" in window&&"caches" in window;
}
export async function canOffer(){
 if(!supported()||!vapidKey||!Object.values(config).every(Boolean)||Notification.permission==="denied"||device()||(getToken()&&getUser()?.role!=="customer"))return false;
 try{
   const {enabled,guests}=await pushApi("/availability");
   return enabled&&(!!getToken()||(guests&&env.VITE_PUSH_GUESTS_ENABLED==="true"))&&await (await import("firebase/messaging")).isSupported();
 }catch{return false}
}
function owner(){
 const u=getUser();
 const id=u?._id||u?.id||u?.userId;
 return getToken()?(id?String(id):null):"guest";
}
const OPT_IN="og.pushOptInOwner";
let binding=null;
function optedIn(){try{return localStorage.getItem(OPT_IN)}catch{return null}}
function rememberOwner(who){try{if(who!=="guest")localStorage.setItem(OPT_IN,who)}catch{/* storage unavailable */}}
function forgetOwner(who){try{if(optedIn()===who)localStorage.removeItem(OPT_IN)}catch{/* storage unavailable */}}
export async function disableDevice(){
 const d=device();
 if(d)forgetOwner(d.owner);
 else forgetOwner(owner());
 await disconnect();
}
export function enable(refresh=false){
 if(binding)return binding;
 binding=bindDevice(refresh).finally(()=>{binding=null});
 return binding;
}
async function bindDevice(refresh){
 const who=owner(),previous=device();
 if(!who||!supported()||(getToken()&&getUser()?.role!=="customer"))throw Error("Device alerts unavailable.");
 const permission=Notification.permission==="granted"?"granted":refresh?Notification.permission:await Notification.requestPermission();
 if(permission!=="granted")throw Error("Notifications are off. Check site permissions in browser settings.");
 try{
   await waitForBindingCleanup();
   const [app,fcm]=await Promise.all([import("firebase/app"),import("firebase/messaging")]);
   const reg=await navigator.serviceWorker.getRegistration("/");
   if(reg?.active&&reg.active.scriptURL!==location.origin+"/organigo-push.js")throw Error();
   await navigator.serviceWorker.register("/organigo-push.js",{scope:"/",updateViaCache:"none"});
   const serviceWorkerRegistration=await navigator.serviceWorker.ready;
   const instance=app.getApps().find(a=>a.name==="push")||app.initializeApp(config,"push");
   const token=await fcm.getToken(fcm.getMessaging(instance),{vapidKey,serviceWorkerRegistration});
   const installation=localStorage.getItem("og.install")||Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,"0")).join("");
   localStorage.setItem("og.install",installation);
   if(who!==owner()||previous?.marker!==device()?.marker)throw Error();
   const {marker}=await pushApi("/register",{installation,token,refresh,consent:true,guestProducts:who==="guest"});
   if(who!==owner()||previous?.marker!==device()?.marker){
     // The request may have finished after logout or another account login.
     // Unbind only the registration just created; never remove a newer one.
     fetch(endpoint+"/unbind",{method:"POST",keepalive:true,headers:{"Content-Type":"application/json"},body:JSON.stringify({installation,marker})}).catch(()=>{});
     throw Error();
   }
   localStorage.setItem("og.device",JSON.stringify({installation,marker,owner:who,time:Date.now()}));
   try{
     const cache=await caches.open("og-consent");
     if(device()?.marker!==marker)throw Error();
     await cache.put("/og-binding",new Response(marker));
     if(who!==owner()||device()?.marker!==marker)throw Error();
     rememberOwner(who);
   }catch(err){if(device()?.marker===marker)disconnect();throw err}
 }catch(err){if(refresh&&err.status===403&&device()?.marker===previous?.marker)disconnect();throw Error("Could not connect this browser. Try again in Account & Privacy.",{cause:err})}
}
export async function refreshDevice(){
 flushUnbind();
 const d=device(),who=owner();
 if(d){
   if(!supported()||Notification.permission!=="granted"){
     forgetOwner(d.owner);
     return disconnect();
   }
   if(getToken()&&who!==d.owner){await disconnect();return}
   if(who===d.owner&&getToken()&&getUser()?.role==="customer")rememberOwner(who);
   if(who===d.owner&&Date.now()-d.time>86400000)await enable(true).catch(()=>{});
   return;
 }
 // Automatic rebind is limited to the previously consenting customer, with
 // browser permission already granted. Never prompt or opt in a new account.
 if(getToken()&&getUser()?.role==="customer"&&who&&optedIn()===who&&supported()&&Notification.permission==="granted"){
   if(await canOffer()&&who===owner()&&!device())await enable().catch(()=>{});
 }
}
