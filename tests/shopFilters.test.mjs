import test from "node:test";
import assert from "node:assert/strict";
import {matchesShop,preparation,unitOf} from "../src/utils/shopFilters.mjs";
const item={stock:4,productType:"both",packs:[
  {unit:"Whole / 1 kg",price:80,stock:4},
  {unit:"Sliced / 250 g",price:35,stock:3,originalPrice:40},
  {unit:"Peeled / 500 g",price:30,stock:0}
]};
test("all pack constraints must match the same available variant",()=>{
  assert.equal(matchesShop(item,{prep:"Cut",pack:"250 g",max:"35",offer:"yes"}),true);
  assert.equal(matchesShop(item,{prep:"Whole",max:"35"}),false);
  assert.equal(matchesShop(item,{prep:"Peeled"}),false);
  assert.equal(unitOf(item.packs[0]),"1 kg");
  assert.equal(preparation(item.packs[2]),"Peeled");
});
test("availability, wholesale and dietary labels require catalog evidence",()=>{
  assert.equal(matchesShop(item,{sale:"wholesale"}),true);
  assert.equal(matchesShop(item,{diet:"VEG"}),false);
  assert.equal(matchesShop({stock:0,foodType:"VEG"},{diet:"VEG",stock:"out"}),true);
  assert.equal(matchesShop({stock:1,productType:"retail"},{sale:"wholesale"}),false);
});
