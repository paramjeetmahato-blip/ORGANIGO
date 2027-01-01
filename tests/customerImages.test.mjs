import test from "node:test";
import assert from "node:assert/strict";
import {imageCandidates,optimizedImage,retryOriginal} from "../src/utils/optimizedImage.mjs";

test("Try optimized, original and gallery images once each",()=>{
  const src="https://res.cloudinary.com/oz9kr1te/image/upload/v123/organigo/products/"+"a".repeat(64)+".webp";
  assert.notEqual(optimizedImage(src),src);
  assert.deepEqual(imageCandidates(src,[src,"/extra.jpg",null]),[optimizedImage(src),src,"/extra.jpg"]);
  assert.deepEqual(imageCandidates("",["/extra.jpg"]),["/extra.jpg"]);
  const img={
    src:optimizedImage(src),
    srcset:"optimized 400w",
    getAttribute(name){return this[name] ?? null},
    removeAttribute(name){delete this[name]}
  };
  let failed=false;
  retryOriginal({currentTarget:img},src,()=>{failed=true});
  assert.equal(img.src,src);
  assert.equal(img.srcset,undefined);
  assert.equal(failed,false);
  retryOriginal({currentTarget:img},src,()=>{failed=true});
  assert.equal(failed,true);
});

import {suggestFoodType} from "../src/utils/suggestFoodType.mjs";
import {responsiveImageSet} from "../src/utils/optimizedImage.mjs";

test("Food suggestions distinguish common dishes and leave uncertain products unmarked",()=>{
  assert.equal(suggestFoodType("Veg Thali"),"VEG");
  assert.equal(suggestFoodType("Non-veg Thali"),"NON_VEG");
  assert.equal(suggestFoodType("Egg roll"),"NON_VEG");
  assert.equal(suggestFoodType("Plant based chicken"),"");
  assert.equal(suggestFoodType("Soap"),"");
});
test("Responsive photos preserve aspect ratio and only transform trusted uploads",()=>{
  const src="https://res.cloudinary.com/oz9kr1te/image/upload/v123/organigo/products/"+"b".repeat(64)+".jpg";
  for(const size of [160,400,800])assert.ok(responsiveImageSet(src).includes("c_fit,h_"+size+",w_"+size));
  assert.equal(responsiveImageSet("/services/table.jpg"),undefined);
});
