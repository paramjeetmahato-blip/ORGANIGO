import test from "node:test";
import assert from "node:assert/strict";
import {findAddressPin} from "../src/services/maps.js";
const address={houseNo:"Private Building",area:"Pulhatu",city:"Chaibasa",state:"Jharkhand",pincode:"833201"};
test("Manual address checks PIN before requesting coordinates",async t=>{
  const call=t.mock.method(globalThis,"fetch",async()=>{throw Error("unexpected")});
  await assert.rejects(findAddressPin({...address,pincode:"000000"}),/six-digit PIN/);
  assert.equal(call.mock.callCount(),0);
});
test("Fallback geocodes only locality and returns a candidate for manual confirmation",async t=>{
  t.mock.method(globalThis,"fetch",async url=>{
    const params=new URL(url).searchParams;
    assert.equal(params.get("countrycodes"),"in");
    assert.equal(params.get("q"),"Pulhatu, Chaibasa, Jharkhand, 833201");
    return {ok:true,json:async()=>[{lat:"22.55",lon:"85.8",display_name:"Chaibasa"}]};
  });
  assert.deepEqual(await findAddressPin(address),{latitude:22.55,longitude:85.8,label:"Chaibasa"});
});
test("Unknown street never silently picks the store pin",async t=>{
  t.mock.method(globalThis,"fetch",async()=>({ok:true,json:async()=>[]}));
  await assert.rejects(findAddressPin(address),/No matching area/);
});
