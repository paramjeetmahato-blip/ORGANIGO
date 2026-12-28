import {test} from "node:test";
import assert from "node:assert/strict";
import {mapUrl} from "../src/utils/mapUrl.mjs";

test("Ola Maps uses validated coordinates only",()=>{
  const point={latitude:"22.55",longitude:85.8,phone:"private"};
  assert.equal(mapUrl(point),"/map#22.55,85.8");
  assert.equal(mapUrl(point,true),"/map#22.55,85.8,route");
});
test("No map link for missing or invalid pins",()=>{
  for(const latitude of [null,undefined,""," ",91,-91,NaN,Infinity,false,[],"0&extra=1"]){
    assert.equal(mapUrl({latitude,longitude:0}),null);
  }
  assert.equal(mapUrl({latitude:0,longitude:181}),null);
  assert.ok(mapUrl({latitude:0,longitude:-180}));
});
