const key = import.meta.env?.VITE_GOOGLE_MAPS_API_KEY?.trim();
export const mapsEnabled = Boolean(key);
let loading;

export async function mapsLibrary(name) {
  if (!key) throw new Error("Maps unavailable");
  if (!loading) loading = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    const fail = () => reject(new Error("Map service unavailable"));
    const timeout = setTimeout(fail, 10000);
    window.gm_authFailure = () => {
      fail();
      window.dispatchEvent(new Event("maps-unavailable"));
    };
    window.organigoMapsReady = () => {
      clearTimeout(timeout);
      resolve(window.google.maps);
    };
    script.async = true;
    script.onerror = fail;
    script.src = "https://maps.googleapis.com/maps/api/js?" + new URLSearchParams({
      key, region:"IN", loading:"async", callback:"organigoMapsReady"
    });
    document.head.append(script);
  });
  return (await loading).importLibrary(name);
}

export async function lookupPin(latitude, longitude) {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude)>90 || Math.abs(longitude)>180)
    throw new Error("Invalid coordinates");
  if (key) {
    try {
      const {Geocoder} = await mapsLibrary("geocoding");
      const {results} = await new Geocoder().geocode({location:{lat:latitude,lng:longitude}});
      const result = results[0];
      if (result) {
        const part = type => result.address_components.find(c=>c.types.includes(type))?.long_name || "";
        return {display_name:result.formatted_address,address:{
          road:part("route"), suburb:part("sublocality_level_1") || part("sublocality"),
          city:part("locality") || part("administrative_area_level_3"),
          state:part("administrative_area_level_1"), postcode:part("postal_code")
        }};
      }
    } catch {
      throw new Error("Address lookup unavailable");
    }
    throw new Error("No matching address");
  }
  const params = new URLSearchParams({format:"jsonv2",lat:latitude,lon:longitude,addressdetails:1});
  const response = await fetch("https://nominatim.openstreetmap.org/reverse?"+params,{signal:AbortSignal.timeout(9000)});
  if (!response.ok) throw new Error("Address lookup failed");
  return response.json();
}

export async function findAddressPin({houseNo,area,city,state,pincode}) {
  const address = [houseNo,area,city,state,pincode,"India"].filter(Boolean).join(", ");
  if (!area.trim() || !city.trim() || !state.trim() || !/^[1-9]\d{5}$/.test(pincode))
    throw new Error("Enter your area, city, state and six-digit PIN first.");
  if (mapsEnabled) {
    const {Geocoder} = await mapsLibrary("geocoding");
    const {results} = await new Geocoder().geocode({address, componentRestrictions:{country:"IN",postalCode:pincode}});
    const hit = results[0];
    if (hit) return {latitude:hit.geometry.location.lat(),longitude:hit.geometry.location.lng(),label:hit.formatted_address};
  } else {
    // Only send the locality for a fallback lookup. The customer positions the entrance pin.
    const params = new URLSearchParams({q:[area,city,state,pincode].join(", "),format:"jsonv2",countrycodes:"in",limit:1});
    const response = await fetch("https://nominatim.openstreetmap.org/search?"+params,{signal:AbortSignal.timeout(9000)});
    if (response.ok) {
      const [hit] = await response.json();
      if (hit) return {latitude:Number(hit.lat), longitude:Number(hit.lon),label:hit.display_name};
    }
  }
  throw new Error("No matching area. Tap your entrance on the map instead.");
}
