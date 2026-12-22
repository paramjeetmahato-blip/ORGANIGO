import test from "node:test";
import assert from "node:assert/strict";
import {cityMatches} from "../src/utils/cityMatches.mjs";
test("city and PIN work without external services",()=>{
  for(const q of ["chaibasa"," Chaibasa, Jharkhand ","833201","चाईबासा","Chai basa"]) {
    const [city]=cityMatches(q);
    assert.equal(city.name,"Chaibasa");
    assert.equal(city.approximate,true);
    assert.equal(city.exact,true);
    assert.equal(Number(city.lat),22.5504);
  }
});
test("outside cities stay distinct and unknown streets never resolve to hub",()=>{
  assert.equal(cityMatches("Tata")[0].name,"Jamshedpur");
  assert.equal(cityMatches("Ranchi")[0].name,"Ranchi");
  assert.equal(cityMatches("chai")[0].exact,false);
  for(const q of ["Chaibasa road"," ","833200","833","Ranchi Road"]) assert.deepEqual(cityMatches(q),[]);
});
