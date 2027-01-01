import test from "node:test";
import assert from "node:assert/strict";
import {mediaDisplayLabel,mediaFallbackSvg} from "../src/utils/mediaLabels.mjs";
test("department, preparation and product fallbacks are meaningful",()=>{
 assert.equal(mediaDisplayLabel("/categories/mart-market.webp"),"Mart");
 assert.equal(mediaDisplayLabel("/categories/harvest-market.webp"),"Harvest");
 assert.equal(mediaDisplayLabel("/categories/feast-market.webp"),"Feast");
 assert.equal(mediaDisplayLabel("/prep/0.jpg"),"Peeled produce");
 assert.equal(mediaDisplayLabel("/prep/0.jpg","Peeled Garlic"),"Peeled Garlic");
 assert.equal(mediaDisplayLabel("https://example.invalid/1.jpg"),"Image unavailable");
});
test("fallback SVG escapes text and never requests a remote asset",()=>{
 const svg=decodeURIComponent(mediaFallbackSvg("/categories/mart-market.webp"));
 assert.match(svg,/^data:image\/svg\+xml,/);
 assert.match(svg,/>Mart</);
 const unsafe=decodeURIComponent(mediaFallbackSvg("",'<script>alert(1)</script>'));
 assert.ok(!unsafe.includes("<script>"));
 assert.ok(unsafe.includes("&lt;script&gt;"));
});
