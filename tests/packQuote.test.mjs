import test from "node:test";
import assert from "node:assert/strict";
import {packQuote,withQuantity} from "../src/utils/packQuote.mjs";
const pack = {id:"apple",unit:"Peeled / 250 g",price:44,cuttingPaise:500,bulkMin:3,bulkOffPaise:200};
test("included peeling and quantity discounts use integer paise",()=>{
  assert.deepEqual(packQuote(pack,3),{price:42,total:126,fee:15,saved:6,weight:"750 g"});
  assert.equal(packQuote(pack,4).weight,"1 kg");
  assert.equal(packQuote({...pack,price:44.45},3).total,127.35);
});
test("cart restores base price below threshold and ignores other packs",()=>{
  const line=withQuantity({productId:"apple",packs:[pack]},3);
  assert.equal(line.price,42);
  assert.equal(withQuantity(line,2).price,44);
  assert.equal(withQuantity({...line,productId:"other",price:10},5).price,10);
});
