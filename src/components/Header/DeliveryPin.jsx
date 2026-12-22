import {lazy, Suspense, useState} from "react";
import {mapsEnabled} from "../../services/maps";
import GooglePin from "./GooglePin";
import {mapUrl} from "../../utils/mapUrl.mjs";
import "../../styles/common/DeliveryPin.css";

const MapPicker = lazy(() => import("./MapPicker"));

export default function DeliveryPin({selected, onSelect}) {
  const [open,setOpen] = useState(false);
  const [area,setArea] = useState("");
  const [point,setPoint] = useState(null);
  const center = point || (mapUrl(selected) ? selected : {latitude:22.5504,longitude:85.8025});
  const props = {latitude:center.latitude,longitude:center.longitude,onLocationChange:setPoint};
  const fallback = <MapPicker {...props}/>;
  return <section className="delivery-pin">
    <button type="button" aria-expanded={open} onClick={()=>{
      setPoint(null);
      setArea("");
      setOpen(!open);
    }}>{open ? "Close map" : "Choose on map"}</button>
    {open && <>
      <p>Tap your entrance or drag the pin to your delivery point.</p>
      <Suspense fallback={<p>Loading map…</p>}>
        {mapsEnabled ? <GooglePin {...props} fallback={fallback}/> : fallback}
      </Suspense>
      <input type="text" aria-label="Locality or landmark" maxLength={100} value={area}
        placeholder="Locality or landmark (optional)" onChange={event=>setArea(event.target.value)}/>
      {point && <a href={mapUrl(point)} target="_blank" rel="noopener noreferrer">Check pin in Google Maps ↗</a>}
      <button type="button" disabled={!point} onClick={()=>onSelect({
        lat:point.latitude,lon:point.longitude,display_name:area.trim() || "Selected map pin"
      })}>Use this pin</button>
    </>}
  </section>;
}
