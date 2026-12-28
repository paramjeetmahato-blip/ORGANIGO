import {useEffect,useRef,useState} from "react";
import {mapsLibrary} from "../../services/maps";

export default function GooglePin({latitude,longitude,onLocationChange, fixedPin=false, fallback}) {
  const editable=Boolean(onLocationChange);
  const host=useRef(null);
  const api=useRef(null);
  const update=useRef(onLocationChange);
  const point=useRef({lat:Number(latitude),lng:Number(longitude)});
  const [failed,setFailed]=useState(false);
  useEffect(()=>{update.current=onLocationChange},[onLocationChange]);
  useEffect(()=>{
    point.current={lat:Number(latitude),lng:Number(longitude)};
    if(api.current){
      if(api.current.marker) api.current.marker.position=point.current;
      api.current.map.panTo(point.current);
    }
  },[latitude,longitude]);
  useEffect(()=>{
    let active=true;
    const listeners=[];
    const fail=()=>{if(active)setFailed(true)};
    window.addEventListener("maps-unavailable",fail);
    Promise.all([mapsLibrary("maps"),mapsLibrary("marker")]).then(([{Map},{AdvancedMarkerElement}])=>{
      if(!active || !host.current)return;
      const map=new Map(host.current,{center:point.current,zoom:17,mapId:import.meta.env.VITE_GOOGLE_MAP_ID || "DEMO_MAP_ID",
        streetViewControl:false,mapTypeControl:false,fullscreenControl:false,gestureHandling:editable?"greedy":"cooperative"});
      const marker=fixedPin ? null : new AdvancedMarkerElement({map,position:point.current,gmpDraggable:editable,title:editable?"Delivery pin":"Map location"});
      api.current={map,marker};
      const select=({latLng})=>{if(latLng)update.current({latitude:latLng.lat(),longitude:latLng.lng()})};
      if(fixedPin && editable) {
        listeners.push(map.addListener("click",event=>{
          if(event.latLng) map.setCenter(event.latLng);
          select(event);
        }),map.addListener("idle",()=>{
          const latLng=map.getCenter();
          if(latLng && (Math.abs(latLng.lat()-point.current.lat)>1e-6 || Math.abs(latLng.lng()-point.current.lng)>1e-6)) select({latLng});
        }));
      } else if(editable) listeners.push(map.addListener("click",select),marker.addListener("dragend",select));
    }).catch(fail);
    return ()=>{
      active=false;
      window.removeEventListener("maps-unavailable",fail);
      listeners.forEach(l=>l.remove());
      if(api.current?.marker)api.current.marker.map=null;
      api.current=null;
    };
  },[editable,fixedPin]);
  if(failed)return fallback;
  return <section className="organigo-map-section"><div className="organigo-map-picker">
    <div ref={host} className="organigo-map-canvas" aria-label="Delivery pin map"/>
    {fixedPin && <span className="entrance-pin" aria-hidden="true">Deliver here</span>}
  </div></section>;
}
