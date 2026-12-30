import test from "node:test";
import assert from "node:assert/strict";
import {shortcuts,picks,storesFor} from "../src/utils/shopDiscovery.mjs";
import {visibleListings} from "../src/utils/storeCatalog.js";
import {createRequire} from "node:module";
const require=createRequire(import.meta.url);
const {validateContent}=require("../backend/utils/websiteContentValidation.js");
const {pages,publicPage}=require("../backend/config/websiteDefaults.js");
const config=()=>validateContent("landing",pages.landing).landingSettings;
const row=config().discovery.find(r=>r.id==="Fresh");
test("CMS defaults, draft isolation, reorder and publishing",()=>{
  const settings=config();
  settings.discovery.reverse();
  settings.discovery[0].enabled=false;
  const draft=validateContent("landing",{...pages.landing,landingSettings:settings});
  assert.equal(publicPage("landing",{draft,published:pages.landing,publishedAt:new Date()}).landingSettings.discovery[0].id,"daily");
  assert.deepEqual(publicPage("landing",{published:draft,publishedAt:new Date()}).landingSettings.discovery,settings.discovery);
});
test("CMS rejects unknown rows, invalid limits and external photo slots",()=>{
  for(const bad of [{mobile:0},{desktop:100},{id:"Mart"},{enabled:"yes"},{photo:"https://example.org"}]){
    const settings=config();
    Object.assign(settings.discovery[0],bad);
    assert.throws(()=>validateContent("landing",{...pages.landing,landingSettings:settings}),{status:400});
  }
});
test("only visible products, assigned department and real category links",()=>{
  const p={id:"a",shelf:"Fresh",category:"Fruit & vegetables",aisle:"Fruits",stock:2};
  const items=visibleListings([p,{...p,id:"b",aisle:"Vegetables"},{...p,id:"c",stock:0},{...p,id:"d",shelf:"Mart"}],true);
  assert.deepEqual(picks(items,{...row,products:"b,c"}).map(p=>p.id),["b","a"]);
  const links=shortcuts(picks(items,row),row);
  assert.equal(links.length,2);
  assert.equal(links[0].query.get("subcategory"),"group-Vegetables");
  assert.equal(links[0].query.get("category"),p.category);
  assert.equal(shortcuts([{category:"Fresh Cut"}],row)[0].query.get("service"),"Fresh Cut & Salads");
});
test("partners exclude preview, empty and unregistered stores and deduplicate",()=>{
  const store={isPartner:true,storeId:"STR-"+"A".repeat(24),listings:[{shelf:"Kitchen"}]};
  const stores=[store,store,{...store,storeId:"invalid"},{...store,isPartner:false}];
  assert.deepEqual(storesFor({stores,preview:true},[]),[]);
  assert.deepEqual(storesFor({stores},[]).map(s=>s.group),["Restaurants"]);
  assert.deepEqual(storesFor({stores:[{...store,listings:[]}]},[]),[]);
});
