function coordinate(value,limit){
  if(typeof value!=="number" && !(typeof value==="string" && value.trim()))return null;
  const n=Number(value);
  return Number.isFinite(n) && Math.abs(n)<=limit ? n : null;
}

export function mapUrl(point,directions=false){
  const lat=coordinate(point?.latitude,90);
  const lng=coordinate(point?.longitude,180);
  if(lat===null || lng===null)return null;
  const action=directions?"dir/?api=1&destination=":"search/?api=1&query=";
  return "https://www.google.com/maps/"+action+encodeURIComponent(lat+","+lng);
}
