import { useEffect, useRef, useState } from "react";
import API from "../../services/api";
import {olaEnabled} from "../../services/maps";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const DEFAULT_LOCATION = [22.5504, 85.8025];

const ORGANIGO_MARKER = L.divIcon({
  className: "organigo-map-marker-wrapper",
  html: `<svg width="54" height="66" viewBox="0 0 54 66" aria-hidden="true">
    <ellipse cx="27" cy="61" rx="10" ry="3" fill="#123f36" opacity=".32"/>
    <path d="M27 61C22 52 3 40 3 26a24 24 0 0 1 48 0C51 40 32 52 27 61Z" fill="#006c41" stroke="white" stroke-width="3"/>
    <path d="M15 25 27 15 39 25M18 24V36H36V24M24 36V28H30V36" fill="none" stroke="white" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
  </svg>`,
  iconSize: [54, 66],
  iconAnchor: [27, 61],
});

function MapPicker({ latitude, longitude, onLocationChange, fixedPin = false }) {
const initialCoords = useRef([latitude, longitude]);
const mapElement = useRef(null);
const mapInstance = useRef(null);
const markerInstance = useRef(null);
const onLocationChangeRef = useRef(onLocationChange);
const positionChangedByUser = useRef(false);

const [mapStatus, setMapStatus] = useState("Loading map...");

useEffect(() => {
onLocationChangeRef.current = onLocationChange;
}, [onLocationChange]);

useEffect(() => {
if (!mapElement.current || mapInstance.current) return;

const [lat, lng] = initialCoords.current.map(Number);

const validCoordinates =
  Number.isFinite(lat) &&
  Number.isFinite(lng) &&
  Math.abs(lat) <= 90 &&
  Math.abs(lng) <= 180;

const initialPosition = validCoordinates
  ? [lat, lng]
  : DEFAULT_LOCATION;

const map = L.map(mapElement.current, {
  center: initialPosition,
  zoom: 17,
  minZoom: 3,
  maxZoom: 20,
  zoomControl: false,
  ...(fixedPin && {inertia:false, touchZoom:"center", scrollWheelZoom:"center", doubleClickZoom:"center", boxZoom:false, zoomAnimation:false}),
  scrollWheelZoom: true,
});

mapInstance.current = map;

// Primary: Esri World Street Map
const esriStreetMap = L.tileLayer(
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
  {
    subdomains: "abcd",
    maxZoom: 20,
    attribution:
      'Esri, HERE, Garmin, USGS, NGA, EPA, NPS',
  }
);

// Backup: OpenStreetMap
const openStreetMap = L.tileLayer(
  "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
  {
    maxZoom: 19,
    attribution: "&copy; OpenStreetMap contributors",
  }
);

// Satellite: Esri
const satelliteMap = L.tileLayer(
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
  {
    maxZoom: 19,
    attribution:
      "Tiles &copy; Esri and its imagery providers",
  }
);

let esriErrors = 0;
let fallbackActivated = false;

esriStreetMap.on("tileload", () => {
  esriErrors = 0;
  setMapStatus("Map ready");
});

esriStreetMap.on("tileerror", () => {
  esriErrors += 1;

  if (esriErrors >= 4 && !fallbackActivated) {
    fallbackActivated = true;

    if (map.hasLayer(esriStreetMap)) {
      map.removeLayer(esriStreetMap);
    }

    openStreetMap.addTo(map);
    setMapStatus("Using backup street map");
  }
});

openStreetMap.on("tileload", () => {
  setMapStatus("Map ready");
});

openStreetMap.on("tileerror", () => {
  setMapStatus("Map unavailable. Check your internet.");
});

satelliteMap.on("tileload", () => {
  setMapStatus("Satellite map ready");
});

satelliteMap.on("tileerror", () => {
  setMapStatus("Satellite map unavailable");
});

const ola = olaEnabled && import.meta.env.VITE_OLA_RASTER_ENABLED === "true"
  ? L.tileLayer(API + "/api/ola-maps/tiles/{z}/{x}/{y}", {
      maxZoom:20, attribution:'&copy; <a href="https://maps.olakrutrim.com/">Ola Maps</a>'
    }) : null;
if (ola) {
  let errors=0;
  ola.on("tileload",()=>{errors=0;setMapStatus("Map ready")});
  ola.on("tileerror",()=>{
    if (++errors>=3 && map.hasLayer(ola)) {
      map.removeLayer(ola);
      esriStreetMap.addTo(map);
      setMapStatus("Using backup street map");
    }
  });
}
(ola || esriStreetMap).addTo(map);

L.control.layers(
  {
    ...(ola && {"Ola Maps":ola}),
    "Road Map": esriStreetMap,
    "OpenStreetMap": openStreetMap,
    "Satellite": satelliteMap,
  },
  null,
  {
    position: "topright",
    collapsed: true,
  }
).addTo(map);

L.control.zoom({
  position: "bottomright",
}).addTo(map);

const marker = fixedPin ? null : L.marker(initialPosition, {
  icon: ORGANIGO_MARKER,
  draggable: true,
  autoPan: true,
}).addTo(map);

marker?.getElement().setAttribute("aria-label", "Delivery entrance pin");
markerInstance.current = marker;

const updateLocation = (position) => {
  const newLocation = {
    latitude: Number(position.lat.toFixed(7)),
    longitude: Number(position.lng.toFixed(7)),
  };

  positionChangedByUser.current = newLocation;

  if (onLocationChangeRef.current) {
    onLocationChangeRef.current(newLocation);
  }
};

const handleMapClick = (event) => {
  if (fixedPin) map.panTo(event.latlng, {animate:false});
  else marker.setLatLng(event.latlng);
  updateLocation(fixedPin ? map.getCenter() : event.latlng);
};

const handleMarkerDrag = () => {
  updateLocation(marker.getLatLng());
};

map.on("click", handleMapClick);
marker?.on("dragend", handleMarkerDrag);
// Resize and programmatic recentering must never confirm the default hub.
const commitCenter = () => updateLocation(map.getCenter());
const keyboardPan = event => {
  if (event.key.startsWith("Arrow")) map.once("moveend", commitCenter);
};
if (fixedPin) {
  map.on("dragend", commitCenter);
  mapElement.current.addEventListener("keydown", keyboardPan, true);
}

const observer = new ResizeObserver(() => map.invalidateSize({ animate: false }));
observer.observe(mapElement.current);

return () => {
  observer.disconnect();
  map.off("click", handleMapClick);
  marker?.off("dragend", handleMarkerDrag);
  map.off("dragend", commitCenter);
  map.getContainer().removeEventListener("keydown", keyboardPan, true);

  map.remove();

  mapInstance.current = null;
  markerInstance.current = null;
};

}, [fixedPin]);

// Update marker when GPS or address search changes coordinates.
useEffect(() => {
const map = mapInstance.current;
const marker = markerInstance.current;

if (!map) return;

const lat = Number(latitude);
const lng = Number(longitude);

if (
  !Number.isFinite(lat) ||
  !Number.isFinite(lng) ||
  Math.abs(lat) > 90 ||
  Math.abs(lng) > 180
) {
  return;
}

const newPosition = [lat, lng];

marker?.setLatLng(newPosition);

if (positionChangedByUser.current?.latitude === lat && positionChangedByUser.current?.longitude === lng) {
  positionChangedByUser.current = false;
  return;
}

map.setView(newPosition, Math.max(map.getZoom(), 17), {
  animate: !fixedPin,
});

}, [latitude, longitude, fixedPin]);

return (
<section className="organigo-map-section">
  <div className="organigo-map-picker">
    <div
      ref={mapElement}
      aria-label={fixedPin ? "Delivery map. Use arrow keys to adjust your entrance." : "Location map"}
      className="organigo-map-canvas"
    />

    {fixedPin && <span aria-hidden="true" className="entrance-pin">Deliver here</span>}
    <div
      className="organigo-map-status"
      aria-live="polite"
    >
      {mapStatus}
    </div>
  </div>

</section>

);
}

export default MapPicker;