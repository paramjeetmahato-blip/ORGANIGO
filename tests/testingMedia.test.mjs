import test from "node:test";
import assert from "node:assert/strict";
import {TESTING_MEDIA_MAP,testingMediaEnabled,testingMediaUrl,testingMediaOriginal,testingMediaCandidates} from "../src/utils/frontendTestingMedia.mjs";
import {rewriteTestingCss} from "../tools/testingMediaCss.mjs";
import {optimizedImage,responsiveImageSet,imageCandidates} from "../src/utils/optimizedImage.mjs";
test("all 75 public display routes target verified testing namespace only",()=>{
 const rows=Object.entries(TESTING_MEDIA_MAP);
 assert.equal(rows.length,75);
 for(const [src,base] of rows){
  assert.match(base,/^https:\/\/res\.cloudinary\.com\/oz9kr1te\/image\/upload\/v\d+\/organigo\/testing\/[a-z0-9/-]+\/[a-f0-9]{64}\.(?:png|webp|jpe?g)$/);
  assert.equal(testingMediaOriginal(src,true),base);
  assert.match(testingMediaUrl(src,400,true),/\/f_auto,q_auto,c_limit,w_400\//);
  assert.deepEqual(testingMediaCandidates(src,true),[testingMediaUrl(src,undefined,true),src]);
 }
});
test("production and unknown assets retain original references",()=>{
 assert.equal(testingMediaEnabled(),false);
 for(const src of ["/categories/fruits.webp","/icons.svg","/organigo-favicon.png","/prep/0.jpg","https://example.test/x","data:image/png;base64,x","/__proto__",undefined]){
  assert.equal(testingMediaUrl(src,400,false),src);
  if(src&&!Object.hasOwn(TESTING_MEDIA_MAP,src))assert.equal(testingMediaUrl(src,400,true),src);
 }
 assert.equal(optimizedImage("/categories/fruits.webp","card"),"/categories/fruits.webp");
 assert.equal(responsiveImageSet("/categories/fruits.webp"),undefined);
 assert.deepEqual(imageCandidates("/categories/fruits.webp"),["/categories/fruits.webp"]);
});
test("CSS only replaces exact candidate URLs in explicit testing mode",()=>{
 const input=".a{background:url('/categories/fruits.webp')} .b{background:url(/icons.svg)}";
 assert.equal(rewriteTestingCss(input,false),input);
 const out=rewriteTestingCss(input,true);
 assert.match(out,/res\.cloudinary\.com/);
 assert.match(out,/url\(\/icons\.svg\)/);
 assert.ok(!out.includes("url('/categories/fruits.webp')"));
});
