import test from "node:test";
import assert from "node:assert/strict";
import { shelfFor, visibleListings } from "../src/utils/storeCatalog.js";

test("automatic department mapping for existing catalogue categories", () => {
  const groups = {
    Fresh: ["Fruits", "Vegetables", "Fresh Cut", "Salads & Juices", "Fresh Juice", "Salads", "Peeled Vegetables"],
    Kitchen: ["School Tiffin", "Restaurant Meals", "Lunch"],
    Mart: ["Dairy", "Bakery", "Atta, Rice & Dal", "Snacks"]
  };
  for (const [shelf, categories] of Object.entries(groups))
    for (const name of categories) assert.equal(shelfFor(name, "Auto"), shelf, name);
  assert.equal(shelfFor("Salads & Juices", "Kitchen"), "Kitchen");
  assert.equal(shelfFor("All", undefined, "Juices & Beverages"), "Fresh");
});

test("both sellers remain eligible, with stock and device rules intact", () => {
  const rows = [{stock:1}, {stock:3,isPartner:true}, {stock:0}, {stock:2,isActive:false},
    {stock:1,homepage:"Mobile"}, {stock:1,homepage:"Desktop"}];
  for (const mobile of [true,false])
    assert.deepEqual(visibleListings(rows,mobile), [rows[0],rows[1],rows[mobile?4:5]]);
});

import {adminPath,adminTab} from "../src/admin/routes.mjs";
import {department} from "../src/utils/entry.mjs";
test("marketplace reports have owner-only paths and stable department links",()=>{
  for(const view of ["stockReport","variants","menus","migration","approvals"]){
    const path=adminPath("/super-admin",view);
    assert.equal(adminTab("/super-admin",path),view);
    assert.notEqual(adminTab("/admin",path.replace("/super-admin","/admin")),view);
  }
  assert.equal(department("/fresh").label,"Harvest");
  assert.equal(department("/food").label,"Feast");
  assert.equal(department("/market").label,"Mart");
});
