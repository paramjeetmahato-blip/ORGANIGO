import React, { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const DEFAULT_LOCATION = [22.5504, 85.8025];

const ORGANIGO_MARKER = L.divIcon({
  className: "organigo-map-marker-wrapper",
  html: `
    <div class="organigo-map-marker">
      <div class="organigo-map-marker-inner">
        <svg viewBox="0 0 24 24" width="25" height="25"
          fill="none" stroke="white" stroke-width="2"
          stroke-linecap="round" stroke-linejoin="round">
          <path d="M3 10.5L12 3l9 7.5"/>
          <path d="M5 9.5V21h14V9.5"/>
          <path d="M9 21v-7h6v7"/>
        </svg>
      </div>
      <span class="organigo-map-marker-shadow"></span>
    </div>
  `,
  iconSize: [42, 52],
  iconAnchor: [21, 48],
});

function MapPicker({ latitude, longitude, onLocationChange }) {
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

const lat = Number(latitude);
const lng = Number(longitude);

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

esriStreetMap.addTo(map);

L.control.layers(
  {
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

const marker = L.marker(initialPosition, {
  icon: ORGANIGO_MARKER,
  draggable: true,
  autoPan: true,
}).addTo(map);

marker.bindTooltip("Drag pin to your main entrance", {
  direction: "top",
  offset: [0, -42],
});

markerInstance.current = marker;

const updateLocation = (position) => {
  const newLocation = {
    latitude: Number(position.lat.toFixed(7)),
    longitude: Number(position.lng.toFixed(7)),
  };

  positionChangedByUser.current = true;

  if (onLocationChangeRef.current) {
    onLocationChangeRef.current(newLocation);
  }
};

const handleMapClick = (event) => {
  marker.setLatLng(event.latlng);
  updateLocation(event.latlng);
};

const handleMarkerDrag = () => {
  updateLocation(marker.getLatLng());
};

map.on("click", handleMapClick);
marker.on("dragend", handleMarkerDrag);

const resizeTimer = setTimeout(() => {
  map.invalidateSize();
}, 300);

return () => {
  clearTimeout(resizeTimer);

  map.off("click", handleMapClick);
  marker.off("dragend", handleMarkerDrag);

  map.remove();

  mapInstance.current = null;
  markerInstance.current = null;
};

}, []);

// Update marker when GPS or address search changes coordinates.
useEffect(() => {
const map = mapInstance.current;
const marker = markerInstance.current;

if (!map || !marker) return;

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

marker.setLatLng(newPosition);

if (positionChangedByUser.current) {
  positionChangedByUser.current = false;
  return;
}

map.setView(newPosition, Math.max(map.getZoom(), 17), {
  animate: true,
});

}, [latitude, longitude]);

return (
<section className="organigo-map-section">
<div className="organigo-map-heading">
<div>
<span className="organigo-map-eyebrow">
ORGANIGO DELIVERY
</span>

      <strong>Pinpoint your entrance</strong>

      <small>
        Select your home's main gate or office entrance.
      </small>
    </div>

    <span className="organigo-map-heading-icon">
      <svg
        viewBox="0 0 24 24"
        width="25"
        height="25"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z" />
        <path d="M9 3v15" />
        <path d="M15 6v15" />
      </svg>
    </span>
  </div>

  <div className="organigo-map-picker">
    <div
      ref={mapElement}
      className="organigo-map-canvas"
    />

    <div
      className="organigo-map-status"
      aria-live="polite"
    >
      {mapStatus}
    </div>
  </div>

  <div className="organigo-map-hint">
    <span className="organigo-map-hint-icon">
      <svg
        viewBox="0 0 24 24"
        width="21"
        height="21"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M12 21s7-5.5 7-12a7 7 0 1 0-14 0c0 6.5 7 12 7 12z" />
        <circle cx="12" cy="9" r="2.5" />
      </svg>
    </span>

    <span className="organigo-map-hint-text">
      <strong>Mark your main entrance</strong>

      <small>
        Zoom in and drag the pin to your home gate,
        building entrance or office door.
      </small>
    </span>
  </div>

  {Number.isFinite(Number(latitude)) &&
    Number.isFinite(Number(longitude)) && (
      <div className="organigo-map-coordinates">
        <span>
          Latitude: {Number(latitude).toFixed(7)}
        </span>

        <span>
          Longitude: {Number(longitude).toFixed(7)}
        </span>
      </div>
    )}
</section>

);
}

export default MapPicker;