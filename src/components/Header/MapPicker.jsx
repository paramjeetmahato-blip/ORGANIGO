import {useEffect,useRef,useState} from "react";
import base from "../../services/api";
import "../../styles/common/OlaView.css";

function resource(url) {
  const source=new URL(url,"https://api.olamaps.io");
  if(source.origin!=="https://api.olamaps.io" || !source.pathname.startsWith("/tiles/vector/"))
    throw new Error("Unexpected map resource");
  const endpoint=new URL(base+"/api/ola-maps/vector",window.location.origin);
  endpoint.searchParams.set("path",decodeURIComponent(source.pathname));
  return {url:endpoint.href};
}

export default function MapPicker({latitude,longitude,onLocationChange,route}) {
  const host=useRef(null);
  const mapRef=useRef(null);
  const marker=useRef(null);
  const callback=useRef(onLocationChange);
  const center=useRef(null);
  const [message,setMessage]=useState("Loading Ola Maps…");
  const editing=Boolean(onLocationChange);
  useEffect(()=>{callback.current=onLocationChange},[onLocationChange]);
  useEffect(()=>{
    const next=[Number(longitude),Number(latitude)];
    if(!next.every(Number.isFinite)) return;
    center.current=next;
    const map=mapRef.current;
    marker.current?.setLngLat(next);
    if(map && !route && map.getCenter().distanceTo(next)>0.25) map.jumpTo({center:next},{external:true});
  },[latitude,longitude,route]);

  useEffect(()=>{
    let disposed=false,map,observer;
    async function start(){
      const lib = import.meta.env.DEV
        ? (await Promise.all([import("maplibre-gl"), import("maplibre-gl/dist/maplibre-gl.css")]))[0].default
        : await import("./mapEngine");
      if(disposed) return;
      const target=center.current||[85.8025,22.5504];
      map=new lib.Map({
        container:host.current, center:target,zoom:17,maxZoom:20,
        style:"https://api.olamaps.io/tiles/vector/v1/styles/default-light-standard/style.json",
        transformRequest:resource,attributionControl:false,dragRotate:false,touchPitch:false
      });
      mapRef.current=map;
      map.addControl(new lib.AttributionControl({customAttribution:"© Ola Maps",compact:true}));
      observer=new ResizeObserver(()=>map.resize({external:true}));
      observer.observe(host.current);
      map.on("error",()=>{if(!disposed)setMessage("Some map data is unavailable. Check your connection.")});
      map.on("load",()=>{
        if(disposed)return;
        setMessage("");
        if(route){
          map.addSource("road",{type:"geojson",data:{type:"LineString",coordinates:route}});
          map.addLayer({id:"road",type:"line",source:"road",paint:{"line-color":"#087249","line-width":6}});
          new lib.Marker({color:"#2563eb"}).setLngLat(route[0]).addTo(map);
          const bounds=new lib.LngLatBounds(target,target);
          route.forEach(p=>bounds.extend(p));
          map.fitBounds(bounds,{padding:48,maxZoom:17,duration:0});
        }
      });
      if(editing){
        map.on("click",e=>map.jumpTo({center:e.lngLat}));
        map.on("moveend",e=>{
          if(e.external || disposed)return;
          const {lat,lng}=map.getCenter();
          callback.current?.({latitude:lat,longitude:lng});
        });
      } else marker.current=new lib.Marker({color:"#087249"}).setLngLat(target).addTo(map);
    }
    start().catch(()=>{if(!disposed)setMessage("Ola Maps unavailable. Check WebGL and your connection.")});
    return ()=>{disposed=true;observer?.disconnect();map?.remove();mapRef.current=null;marker.current=null};
  },[editing,route]);
  return <section className="organigo-map-section ola-surface" aria-label="Ola Maps">
    <div className="organigo-map-picker">
      <div ref={host} className="organigo-map-canvas"/>
      {editing && <svg className="ola-pin" viewBox="0 0 40 50" aria-hidden="true">
        <path d="M20 48C17 42 2 31 2 20a18 18 0 1 1 36 0C38 31 23 42 20 48Z" fill="#087444" stroke="white" strokeWidth="2"/>
        <circle cx="20" cy="20" r="8" fill="white"/><circle cx="20" cy="20" r="4" fill="#087444"/>
      </svg>}
      {message && <span className="ola-notice" role="status">{message}</span>}
    </div>
  </section>;
}
