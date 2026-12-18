import test from "node:test";
import assert from "node:assert/strict";
import { suggestCategory } from "../src/utils/categoryMaster.js";

const roots = [{_id:"f", name:"Fruits"}, {_id:"v",name:"Vegetables"}];
const categories = ["Fresh Fruits","Seasonal Fruits","Fresh Vegetables","Leafy Vegetables"].map((name,i)=>({
  _id:String(i), name, isActive:true, parentCategory:i<2?"f":"v"
}));
test("store suggestions keep real parent and child IDs for separate produce roots", () => {
  for (const [name,categoryId,subCategoryId] of [
    ["Apple","f","0"], ["Watermelon","f","1"], ["Tomato","v","2"], ["Spinach","v","3"]
  ]) assert.deepEqual(suggestCategory(name,categories,roots),{categoryId,subCategoryId});
});
test("combined produce does not override prepared products or unavailable categories", () => {
  const allowed = [{_id:"p",name:"Fruits & Vegetables"},{_id:"j",name:"Salads & Juices"}];
  assert.equal(suggestCategory("Banana",[],allowed).categoryId,"p");
  assert.equal(suggestCategory("Banana Shake",[],allowed).categoryId,"j");
  assert.equal(suggestCategory("Apple Juice",[],allowed),null);
  assert.equal(suggestCategory("Spinach",categories,[roots[0]]),null);
});
