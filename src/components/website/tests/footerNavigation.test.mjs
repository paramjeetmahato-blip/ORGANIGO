import test from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {readFooterNavigation,faqEntries} from "../footerNavigation.mjs";
const require=createRequire(import.meta.url);
const {footerNavigation}=require("../../../../backend/utils/footerDirectory.js");
test("server directory retains CMS titles and rejects unsafe links",()=>{
  const groups=footerNavigation({careers:"Jobs"});
  assert.deepEqual(readFooterNavigation(groups),groups);
  const bad=structuredClone(groups);bad[1].links[0].path="//example.com";
  assert.deepEqual(readFooterNavigation(bad),[]);
  assert.deepEqual(readFooterNavigation(groups.slice(1)),[]);
  const duplicate=structuredClone(groups);duplicate[0].links[1]=duplicate[0].links[0];
  assert.deepEqual(readFooterNavigation(duplicate),[]);
});
test("FAQ uses only published visible text without static placeholders",()=>{
 assert.deepEqual(faqEntries({sections:[{heading:"Q",text:"A"},{heading:"Private",text:"draft",enabled:false},{heading:"Empty"}]}),[{id:0,question:"Q",answer:"A"}]);
 assert.deepEqual(faqEntries(null),[]);
});
