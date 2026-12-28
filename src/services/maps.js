import base from "./api.js";
async function olaPlaces(body, signal) {
  const timeout = AbortSignal.timeout(5500);
  const response = await fetch(base + "/api/ola-maps/places", {
    method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(body),
    signal:signal ? AbortSignal.any([signal,timeout]) : timeout
  });
  if (!response.ok) throw new Error("Location lookup unavailable");
  return response.json();
}

export async function olaSearch(query,signal,lat,lng) {
  if (query.trim().length < 3) return [];
  try {
    const matches = await olaPlaces({query:query.trim(),lat,lng},signal);
    return Array.isArray(matches) ? matches : [];
  } catch (error) {
    if (signal?.aborted) throw error;
    return [];
  }
}
export function lookupPin(lat,lng) {
  return olaPlaces({lat,lng});
}

export async function findAddressPin({area,city,state,pincode}) {
  if (!area.trim() || !city.trim() || !state.trim() || !/^[1-9]\d{5}$/.test(pincode))
    throw new Error("Enter your area, city, state and six-digit PIN first.");
  const [hit] = await olaSearch([area,city,state,pincode].join(", "));
  if (hit) return {latitude:hit.lat,longitude:hit.lon,label:hit.display_name};
  throw new Error("No matching area. Tap your entrance on the map instead.");
}
