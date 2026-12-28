const destinations=["/shop","/fresh","/mart","/kitchen","/kitchen?view=own","/kitchen?view=restaurants","/my-orders","/account"];
const safe=url=>destinations.includes(url)?url:"/shop";
self.addEventListener("activate",e=>e.waitUntil(self.clients.claim()));
self.addEventListener("push",e=>e.waitUntil((async()=>{
 const d=e.data?.json()?.data;
 const binding=await (await caches.open("og-consent")).match("/og-binding");
 if(!d?.marker||!binding||await binding.text()!==d.marker)return;
 const image=/^\/categories\/[\w-]+\.(webp|jpg|png)$/i.test(d.image)?d.image:undefined;
 await self.registration.showNotification(d.title,{body:d.message,icon:"/og-192.png",image,tag:d.tag,timestamp:Number(d.timestamp)||Date.now(),data:{url:safe(d.url)}});
})()));
self.addEventListener("notificationclick",e=>{
 e.notification.close();
 e.waitUntil(self.clients.openWindow(new URL(safe(e.notification.data?.url),self.location.origin).href));
});
