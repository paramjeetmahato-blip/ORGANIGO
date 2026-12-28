import {useState,useEffect} from "react";
import {useLocation} from "react-router-dom";
import MapPicker from "./Header/MapPicker";
import getAccurateLocation from "./Header/getAccurateLocation";
import base from "../services/api";
import {mapUrl} from "../utils/mapUrl.mjs";

function decode(line){
  let i=0,lat=0,lng=0;
  function delta(){
    let n=0,shift=0,c;
    do{
      c=line.charCodeAt(i++)-63;
      if(!(c>=0 && c<=63)||shift>30)throw Error();
      n|=(c&31)<<shift;
      shift+=5;
    }while(c>=32);
    return n&1?~(n>>1):n>>1;
  }
  const points=[];
  while(i<line.length){
    lat+=delta();lng+=delta();
    if(Math.abs(lat)>9000000||Math.abs(lng)>18000000)throw Error();
    points.push([lng/1e5,lat/1e5]);
  }
  if(points.length<2)throw Error();
  return points;
}

export default function OlaView(){
  const {hash}=useLocation();
  return <Destination key={hash} hash={hash}/>;
}

function Destination({hash}){
  const [lat,lng,mode]=hash.slice(1).split(",");
  const valid=mapUrl({latitude:lat,longitude:lng});
  const latitude=Number(lat),longitude=Number(lng);
  const [route,setRoute]=useState(null);
  const [message,setMessage]=useState("");
  const [attempt,retry]=useState(0);
  useEffect(()=>{
    if(!valid || mode!=="route")return;
    const controller=new AbortController();
    async function load(){
      try{
        const from=await getAccurateLocation();
        if(controller.signal.aborted)return;
        const response=await fetch(base+"/api/ola-maps/directions",{
          method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({from:{latitude:from.latitude,longitude:from.longitude},to:{latitude,longitude}}),
          signal:AbortSignal.any([controller.signal,AbortSignal.timeout(9000)])
        });
        if(!response.ok)throw Error();
        const data=await response.json();
        if(!controller.signal.aborted)setRoute({...data,points:decode(data.line)});
      }catch{
        if(!controller.signal.aborted)setMessage("Route unavailable. Check GPS permission and your connection.");
      }
    }
    const timer=setTimeout(load,10);
    return ()=>{clearTimeout(timer);controller.abort()};
  },[valid,mode,latitude,longitude,attempt]);
  if(!valid)return <p>Invalid map location.</p>;
  return <main className="ola-view">
    <header><strong>ORGANIGO · Ola Maps</strong><small>Destination · {latitude.toFixed(5)}, {longitude.toFixed(5)}</small></header>
    <MapPicker latitude={latitude} longitude={longitude} route={route?.points}/>
    {mode==="route" && <footer aria-live="polite">{route?<><strong>{(route.meters/1000).toFixed(1)} km · {Math.ceil(route.seconds/60)} min</strong>
      {route.steps.length>0 && <ol>{route.steps.map((s,i)=><li key={i}>{s}</li>)}</ol>}</>:
      message?<>{message} <button onClick={()=>{setMessage("");retry(attempt+1)}}>Retry</button></>:"Finding route from your GPS location…"}</footer>}
  </main>;
}
