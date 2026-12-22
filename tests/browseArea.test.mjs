import test from "node:test";
import assert from "node:assert/strict";
import {browseOnly,catalogHeaders,deliveryHeaders} from "../src/utils/deliveryZones.js";
import {writeLocation,readLocation} from "../src/utils/customerLocation.js";

const hub={latitude:22.5504,longitude:85.8025,radius:5,active:true,zones:[]};
const storage=()=>{
  const data=new Map();
  return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
};
for(const key of ["localStorage","sessionStorage"])
  Object.defineProperty(globalThis,key,{value:storage(),configurable:true});
localStorage.setItem("organigoDeliverySettings",JSON.stringify(hub));

for(const [city,latitude,longitude,outside] of [
  ["Ranchi",23.3441,85.3096,true],["Tata",22.8046,86.2029,true],["Chaibasa",22.55,85.8,false]
]){
  test(city+" catalogue and order location",()=>{
    writeLocation({source:"auto-gps",latitude,longitude});
    assert.equal(browseOnly(),outside);
    assert.equal(localStorage.getItem("organigoSelectedLocation"),null);
    assert.equal(deliveryHeaders()["X-Delivery-Lat"],latitude.toFixed(5));
    assert.deepEqual(catalogHeaders(),outside?{}:deliveryHeaders());
  });
}
test("No GPS still permits browsing and a saved address overrides GPS",()=>{
  writeLocation(null);
  assert.deepEqual(catalogHeaders(),{});
  writeLocation({source:"auto-gps",latitude:23.3441,longitude:85.3096});
  sessionStorage.setItem("organigoUser",JSON.stringify({role:"customer"}));
  assert.equal(browseOnly(),true);
  writeLocation({source:"saved-address",latitude:22.55,longitude:85.8});
  assert.equal(readLocation().source,"saved-address");
  assert.equal(browseOnly(),false);
});
