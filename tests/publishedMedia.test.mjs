import test from "node:test";
import assert from "node:assert/strict";
import {PUBLISHED_MEDIA} from "../src/utils/publishedMedia.mjs";
import {rewritePublishedCss} from "../tools/publishedMedia.mjs";
test("76 approved public paths target production CDN only",()=>{
 assert.equal(Object.keys(PUBLISHED_MEDIA).length,76);
 for(const [source,destination] of Object.entries(PUBLISHED_MEDIA)){
  assert.match(source,/^\/(categories|prep|services)\//);
  assert.match(destination,/^https:\/\/res\.cloudinary\.com\/oz9kr1te\/image\/upload\/f_auto,q_auto\/v\d+\/organigo\/production\/[a-z0-9/-]+\/[a-f0-9]{64}\.(?:png|webp|jpe?g)$/);
 }
 assert.ok(!Object.hasOwn(PUBLISHED_MEDIA,"/organigo-final.png"));
 assert.equal(rewritePublishedCss(".a{background:url(/icons.svg)}"),".a{background:url(/icons.svg)}");
 assert.ok(rewritePublishedCss(".a{background:url('/categories/mart-market.webp')}").includes("/production/"));
});
