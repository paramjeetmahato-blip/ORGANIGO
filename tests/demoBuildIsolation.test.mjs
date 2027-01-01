import test from "node:test";
import assert from "node:assert/strict";
import {demoImages} from "../demoImages.mjs";
const fixture="/repo/src/admin/pages/chaibasaDemo.json";
const data=JSON.stringify([{sku:"DEMO-A",image:"data:image/jpeg;base64,aGVsbG8="},{sku:"DEMO-B",image:"data:image/jpeg;base64,aGVsbG8="}]);
test("normal production builds strip demo fixture data without emitting any images",()=>{
 const plugin=demoImages(),emitted=[];
 plugin.configResolved({mode:"production"});plugin.buildStart();
 assert.equal(plugin.transform.call({emitFile:x=>emitted.push(x)},data,fixture).code,"[]");
 assert.equal(emitted.length,0);
 assert.equal(plugin.transform.call({},"[]","/repo/src/realProducts.json"),undefined);
});
test("explicit catalogue testing build preserves samples and deduplicates emitted files",()=>{
 const plugin=demoImages(),emitted=[];
 plugin.configResolved({mode:"catalog-testing"});plugin.buildStart();
 const rows=JSON.parse(plugin.transform.call({emitFile:x=>emitted.push(x)},data,fixture).code);
 assert.equal(rows.length,2);assert.equal(emitted.length,1);
 assert.match(rows[0].image,/^\/assets\/demo-[a-f0-9]{20}\.jpg$/);
 assert.equal(rows[0].image,rows[1].image);
});
