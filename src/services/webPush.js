import {getToken,getUser} from "../utils/auth";
import {endpoint,device,disconnect,flushUnbind} from "../utils/pushDisconnect";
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
 return getToken()?String(u?._id||u?.id||u?.userId||"customer"):"guest";
}
export async function enable(refresh=false){
 const who=owner(),previous=device();
 if(!supported()||(refresh?Notification.permission:await Notification.requestPermission())!=="granted")throw Error("Notifications are off. Check site permissions in browser settings.");
 try{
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
   if(who!==owner()||previous?.marker!==device()?.marker)throw Error();
   localStorage.setItem("og.device",JSON.stringify({installation,marker,owner:who,time:Date.now()}));
   try{
     const cache=await caches.open("og-consent");
     if(device()?.marker!==marker)throw Error();
     await cache.put("/og-binding",new Response(marker));
   }catch(err){if(device()?.marker===marker)disconnect();throw err}
 }catch(err){if(refresh&&err.status===403&&device()?.marker===previous?.marker)disconnect();throw Error("Could not connect this browser. Try again in Account.",{cause:err})}
}
export function refreshDevice(){
 flushUnbind();
 const d=device();
 if(!d)return;
 if(!supported()||Notification.permission!=="granted"||(getToken()&&owner()!==d.owner))return disconnect();
 if(owner()===d.owner&&Date.now()-d.time>86400000)enable(true).catch(()=>{});
}
