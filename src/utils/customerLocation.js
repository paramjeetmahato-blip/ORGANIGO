import {getUser} from "./auth";

const key="organigoSelectedLocation";
function store() {
  return getUser()?.role==="customer" ? sessionStorage : localStorage;
}

export function readLocation(){
  try {
    const value=JSON.parse(store().getItem(key));
    // Legacy shared storage could include a different customer's home address.
    if (value?.source==="saved-address" && store()===localStorage) return null;
    return value;
  } catch { return null; }
}

export function writeLocation(value){
  if (value) store().setItem(key,JSON.stringify(value));
  else store().removeItem(key);
}
