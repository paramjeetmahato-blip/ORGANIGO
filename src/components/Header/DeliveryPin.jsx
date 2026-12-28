import {lazy, Suspense, useEffect, useRef, useState} from "react";
import {Link} from "react-router-dom";
import {lookupPin, mapsEnabled} from "../../services/maps";
import getAccurateLocation from "./getAccurateLocation";
import GooglePin from "./GooglePin";
import {mapUrl} from "../../utils/mapUrl.mjs";
import "../../styles/common/DeliveryPin.css";

const MapPicker = lazy(() => import("./MapPicker"));

export default function DeliveryPin({selected, onSelect, canSave, onClose}) {
  const [open,setOpen] = useState(false);
  const [point,setPoint] = useState(null);
  const [result,setResult] = useState(null);
  const [locating,setLocating] = useState(false);
  const [error,setError] = useState("");
  const gps = useRef(0);
  useEffect(()=>()=>{gps.current++},[]);
  function selectPoint(next) {
    gps.current++;
    setLocating(false);
    setError("");
    setPoint(next);
  }
  async function recenter() {
    const id=++gps.current;
    setLocating(true);
    setError("");
    try {
      const {latitude,longitude}=await getAccurateLocation();
      if (gps.current===id) selectPoint({latitude,longitude});
    } catch (err) {
      if (gps.current===id) {
        setError(err.message);
        setLocating(false);
      }
    }
  }
  const center = point || (mapUrl(selected) ? selected : {latitude:22.5504,longitude:85.8025});
  const props = {fixedPin:true,latitude:center.latitude,longitude:center.longitude,onLocationChange:selectPoint};
  const fallback = <MapPicker {...props}/>;
  const address = result?.point === point ? result?.data : null;

  useEffect(()=>{
    if (!point) return;
    let active=true;
    const timer=setTimeout(async()=>{
      try {
        const data=await lookupPin(point.latitude,point.longitude);
        if(active) setResult({point,data});
      } catch {
        if(active) setResult({point,data:{display_name:"Selected map pin"}});
      }
    },350);
    return ()=>{active=false;clearTimeout(timer)};
  },[point]);

  return <section className="delivery-pin">
    <button type="button" aria-expanded={open} onClick={()=>{
      selectPoint(null);
      setOpen(!open);
    }}>{open ? "Close map" : "Choose on map"}</button>
    {open && <>
      <p>Move the map or tap your entrance to place the pin.</p>
      <div className="pin-viewport">
      <Suspense fallback={<p>Loading map…</p>}>
        {mapsEnabled ? <GooglePin {...props} fallback={fallback}/> : fallback}
      </Suspense>
      <button type="button" className="pin-recenter" aria-label="Recenter on my GPS location" disabled={locating} onClick={recenter}>
        <svg width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3" fill="currentColor"/>
          <path d="M12 0v4m0 16v4M0 12h4m16 0h4"/>
        </svg>
      </button>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="pin-summary" role="status">
        <strong>Selected location</strong>
        <span>{locating ? "Finding your location…" : !point ? "Set your entrance on the map" : !address ? "Checking your pin…" :
          address.display_name === "Selected map pin" ? "Address unavailable. Check the pin or enter details manually." : address.display_name}</span>
      </div>
      {point && <a href={mapUrl(point)} target="_blank" rel="noopener noreferrer">Check pin in Google Maps ↗</a>}
      {canSave && !locating && point && address && <Link to="/addresses" state={{newDeliveryAddress:true,entrance:point}}
        onClick={onClose}>+ Add house number &amp; save address</Link>}
      <button type="button" disabled={locating || !address || !point} onClick={()=>onSelect({
        lat:point.latitude,lon:point.longitude,display_name:address.display_name || "Selected map pin"
      })}>Confirm delivery location</button>
    </>}
  </section>;
}
