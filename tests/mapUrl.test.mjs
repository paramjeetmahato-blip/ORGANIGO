import {test} from "node:test";
import assert from "node:assert/strict";
import {mapUrl} from "../src/utils/mapUrl.mjs";

test("Google Maps uses validated coordinates only",()=>{
  const point={latitude:"22.55",longitude:85.8,phone:"private"};
  assert.equal(mapUrl(point),"https://www.google.com/maps/search/?api=1&query=22.55%2C85.8");
  assert.equal(mapUrl(point,true),"https://www.google.com/maps/dir/?api=1&destination=22.55%2C85.8");
});
test("No map link for missing or invalid pins",()=>{
  for(const latitude of [null,undefined,""," ",91,-91,NaN,Infinity,false,[],"0&extra=1"]){
    assert.equal(mapUrl({latitude,longitude:0}),null);
  }
  assert.equal(mapUrl({latitude:0,longitude:181}),null);
  assert.ok(mapUrl({latitude:0,longitude:-180}));
});
