import test from "node:test";
import assert from "node:assert/strict";
import { matchPhoto, inventoryMatch } from "../src/utils/productPhotos.mjs";

test("Local product names, quantities and different produce",()=>{
  assert.deepEqual(matchPhoto("Fresh Aloo 1 kg"),matchPhoto("potato"));
  assert.match(matchPhoto("Kashmiri Apple 500 g").src,/102104/);
  assert.notEqual(matchPhoto("apple").src,matchPhoto("pineapple").src);
  assert.notEqual(matchPhoto("orange juice").src,matchPhoto("orange").src);
  for(const name of ["", "apple juice", "coconut milk", "potato chips", "unknown brand"]) assert.equal(matchPhoto(name),null);
});
test("Exact store photo takes priority over stock photography",()=>{
  const saved = [{name:"Apple 1 kg",image:"saved"}];
  assert.equal(matchPhoto("Apple 1kg",saved).src,"saved");
  assert.notEqual(matchPhoto("Apple 500g",saved).src,"saved");
  assert.notEqual(matchPhoto("Apple",saved).src,"saved");
});
test("Inventory matches barcode, SKU, category and photo status",()=>{
  const row={name:"Bread",sku:"AB-12",barcode:"0012",category:"Bakery",stock:3};
  for(const q of ["ab-12","0012","bakery","Bread"]) assert.ok(inventoryMatch(row,q,"missing"));
  assert.equal(inventoryMatch(row,"","empty"),false);
  assert.equal(inventoryMatch(row,"","low"),true);
  assert.equal(inventoryMatch({...row,image:"saved"},"","missing"),false);
});
