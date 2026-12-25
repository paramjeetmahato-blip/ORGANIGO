import {readLocation} from "./customerLocation.js";
// Only the public catalogue can fall back to browsing without coordinates.
export function browseOnly(point = readLocation()) {
  if (point?.approximate) return true;
  if (!Number.isFinite(point?.latitude) || !Number.isFinite(point?.longitude)) return false;
  try {
    const hub = JSON.parse(localStorage.getItem("organigoDeliverySettings"));
    if (Number.isFinite(hub?.radius) && Number.isFinite(hub.latitude) && Number.isFinite(hub.longitude))
      return !coverage(hub, point.latitude, point.longitude).available;
  } catch { /* Use the latest known coverage when storage is unavailable. */ }
  return point.available === false;
}

export function catalogHeaders() {
  return browseOnly() ? {} : deliveryHeaders();
}

export function deliveryHeaders() {
  try {
    const point=readLocation();
    if (!point?.approximate &&
        Number.isFinite(point?.latitude) &&
        Number.isFinite(point?.longitude) &&
        Math.abs(point.latitude)<=90 &&
        Math.abs(point.longitude)<=180)
      return {"X-Delivery-Lat":point.latitude.toFixed(5),"X-Delivery-Lng":point.longitude.toFixed(5)};
  } catch { /* A guest can browse the default shop without stored coordinates. */ }
  return {};
}

export function coverage(hub,latitude,longitude) {
  const rad=Math.PI/180;
  const matches=[hub,...(hub.zones||[])].map(zone=>{
    const a=Math.sin((latitude-zone.latitude)*rad/2)**2+
      Math.cos(latitude*rad)*Math.cos(zone.latitude*rad)*Math.sin((longitude-zone.longitude)*rad/2)**2;
    const distance=12742*Math.asin(Math.min(1,Math.sqrt(a)));
    return {distance,available:hub.active!==false && distance<=zone.radius};
  }).sort((a,b)=>Number(b.available)-Number(a.available)||a.distance-b.distance);
  return {...matches[0],distance:Number(matches[0].distance.toFixed(2))};
}
