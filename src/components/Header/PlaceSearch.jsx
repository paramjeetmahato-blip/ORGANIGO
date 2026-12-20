import {useEffect, useRef, useState} from "react";
import {mapsEnabled, mapsLibrary} from "../../services/maps";

export default function PlaceSearch({children,onSelect}) {
  const host = useRef(null);
  const handler = useRef(onSelect);
  const [fallback,setFallback] = useState(!mapsEnabled);
  useEffect(()=>{handler.current=onSelect},[onSelect]);
  useEffect(()=>{
    if(fallback) return;
    let active=true, version=0;
    const target=host.current;
    const fail=()=>{if(active) setFallback(true)};
    window.addEventListener("maps-unavailable",fail);
    mapsLibrary("places").then(({PlaceAutocompleteElement})=>{
      if(!active) return;
      const widget=new PlaceAutocompleteElement({includedRegionCodes:["in"]});
      widget.placeholder="Search area, street or PIN";
      widget.addEventListener("gmp-error",fail);
      widget.addEventListener("gmp-select",async ({placePrediction})=>{
        const id=++version;
        try {
          const place=placePrediction.toPlace();
          await place.fetchFields({fields:["formattedAddress","location"]});
          if(active && id===version) handler.current({
            display_name:place.formattedAddress,lat:place.location.lat(),lon:place.location.lng()
          });
        } catch {if(id===version) fail()}
      });
      target.replaceChildren(widget);
    }).catch(fail);
    return ()=>{active=false;target.replaceChildren();window.removeEventListener("maps-unavailable",fail)};
  },[fallback]);
  return fallback ? children : <div ref={host} className="place-widget" aria-label="Search delivery address"/>;
}
