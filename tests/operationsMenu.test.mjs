import test from "node:test";
import assert from "node:assert/strict";
import {operationsGroups} from "../src/admin/utils/operationsMenu.mjs";
import {assignedPortals} from "../src/admin/routes.mjs";
test("keep assigned portals isolated and old operations URL valid",()=>{
 const stores=["OWN","PARTNER","FRANCHISE"].map(branchType=>({branchType}));
 const [ops,franchise,partner]=assignedPortals(stores);
 assert.equal(ops.path,"/store-admin");
 assert.equal(ops.label,"ORGANIGO Operations");
 assert.deepEqual(ops.stores,[stores[0]]);
 assert.deepEqual(partner.stores,[stores[1]]);
 assert.deepEqual(franchise.stores,[stores[2]]);
});
test("operations grouping cannot introduce governance tabs or missing functions",()=>{
 const groups=operationsGroups(["orders","security","dashboard","organization","master","payments"].map(id=>({id})));
 assert.deepEqual(groups.flatMap(g=>g.items.map(i=>i.id)),["dashboard","orders","payments"]);
 assert.deepEqual(operationsGroups([]),[]);
});
