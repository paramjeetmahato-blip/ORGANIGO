import {getUser} from "./auth.js";

const key="organigoSelectedLocation";
let automaticPoint = null;
if (typeof window !== "undefined") {
  window.addEventListener("organigoAuthChanged", () => {
    if (!getUser()) automaticPoint = null;
  });
}
function store() {
  return getUser()?.role==="customer" ? sessionStorage : localStorage;
}

export function readLocation(){
  try {
    const value=JSON.parse(store().getItem(key));
    // Legacy shared storage could include a different customer's home address.
    if (value?.source==="saved-address" && store()===localStorage) return null;
    return value || automaticPoint;
  } catch { return null; }
}

export function writeLocation(value){
  if (value?.source === "auto-gps") { automaticPoint = value; return; }
  automaticPoint = null;
  if (value) store().setItem(key,JSON.stringify(value));
  else store().removeItem(key);
}
