import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import gps from "../src/components/Header/getAccurateLocation.js";
import {browseOnly,coverage} from "../src/utils/deliveryZones.js";
import {readLocation,writeLocation} from "../src/utils/customerLocation.js";

test("GPS is bound only to the location picker action, never to history or permission gate",()=>{
  const source=path=>readFileSync(new URL("../src/"+path,import.meta.url),"utf8");
  const header=source("components/Header.jsx");
  assert.doesNotMatch(source("components/notifications/PermissionGate.jsx"),/startGps|geolocation|setStep\("location"\)/);
  assert.doesNotMatch(header,/organigoRequestGPS|requestLocation|useCurrentLocation\s*\(/);
  assert.match(header,/onUseCurrentLocation=\{useCurrentLocation\}/);
  assert.match(source("components/Header/LocationModal.jsx"),/onClick=\{\(\) => onUseCurrentLocation/);
});
test("one denied GPS watch is cleared with a manual fallback and no retry",async t=>{
  let calls=0,cleared;
  Object.defineProperty(navigator,"geolocation",{configurable:true,value:{
    watchPosition(_,fail,opts){
      calls++;
      assert.equal(opts.enableHighAccuracy,true);
      queueMicrotask(()=>fail({code:1}));
      return 12;
    },
    clearWatch(id){cleared=id}
  }});
  t.after(()=>{delete navigator.geolocation});
  await assert.rejects(gps(),/manually/);
  assert.equal(calls,1);
  assert.equal(cleared,12);
});
test("manual guest selection persists outside radius for browsing only",t=>{
  const items=new Map();
  Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{
    getItem:k=>items.get(k)??null,setItem:(k,v)=>items.set(k,v)
  }});
  t.after(()=>{delete globalThis.localStorage});
  const hub={latitude:22.5504,longitude:85.8025,radius:10,active:true};
  localStorage.setItem("organigoDeliverySettings",JSON.stringify(hub));
  const point={source:"manual",latitude:23.3,longitude:85.3};
  writeLocation(point);
  assert.deepEqual(readLocation(),point);
  assert.equal(browseOnly(),true);
  assert.equal(coverage(hub,point.latitude,point.longitude).available,false);
  assert.equal(coverage(hub,hub.latitude,hub.longitude).available,true);
});
