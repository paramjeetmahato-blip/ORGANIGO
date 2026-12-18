import test from "node:test";
import assert from "node:assert/strict";
import {riderPhone} from "../src/utils/riderPhone.mjs";
test("Indian rider numbers accept prefixes without truncating invalid input",()=>{
  for (const input of ["+91 98765-43210","09876543210","919876543210","9876543210"])
    assert.equal(riderPhone(input),"9876543210");
  assert.equal(riderPhone("9191234567"),"9191234567");
  assert.notEqual(riderPhone("98765432109"),"9876543210");
});
