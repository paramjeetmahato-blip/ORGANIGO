import test from "node:test";
import assert from "node:assert/strict";
import {imageCandidates,optimizedImage,retryOriginal} from "../src/utils/optimizedImage.mjs";

test("Try optimized, original and gallery images once each",()=>{
  const src="https://res.cloudinary.com/oz9kr1te/image/upload/v123/organigo/products/"+"a".repeat(64)+".webp";
  assert.notEqual(optimizedImage(src),src);
  assert.deepEqual(imageCandidates(src,[src,"/extra.jpg",null]),[optimizedImage(src),src,"/extra.jpg"]);
  assert.deepEqual(imageCandidates("",["/extra.jpg"]),["/extra.jpg"]);
  const img={src:optimizedImage(src),getAttribute(){return this.src}};
  let failed=false;
  retryOriginal({currentTarget:img},src,()=>{failed=true});
  assert.equal(img.src,src);
  assert.equal(failed,false);
  retryOriginal({currentTarget:img},src,()=>{failed=true});
  assert.equal(failed,true);
});
