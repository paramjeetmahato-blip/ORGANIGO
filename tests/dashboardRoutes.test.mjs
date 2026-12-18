import test from "node:test";
import assert from "node:assert/strict";
import {adminTab,adminPath,riderPages,assignedPortals} from "../src/admin/routes.mjs";
test("dashboard links round trip and respect branch boundaries",()=>{
  for(const root of ["/franchise","/partner","/store-admin","/super-admin"]){
    for(const tab of ["dashboard","orders","riders","payments","about"])
      assert.equal(adminTab(root,adminPath(root,tab)),tab);
    assert.equal(adminTab(root,root+"/products/new"),root==="/super-admin"?undefined:"add");
    assert.equal(adminTab(root,root+"/stores"),root==="/super-admin"?"store-admins":undefined);
    assert.equal(adminTab(root,root+"/unknown"),undefined);
  }
  assert.equal(adminTab("/partner","/store-admin/orders"),undefined);
  assert.ok(riderPages.includes("orders/history"));
});

test("franchise and partner managers only get their assigned workspace types",()=>{
  const branches=["OWN","FRANCHISE","PARTNER","FRANCHISE"].map((branchType,_id)=>({branchType,_id}));
  const portals=assignedPortals(branches);
  assert.deepEqual(portals.map(p=>[p.path,p.stores.map(s=>s._id)]),[
    ["/store-admin",[0]],["/franchise",[1,3]],["/partner",[2]]
  ]);
  assert.deepEqual(assignedPortals([branches[1]]).map(p=>p.path),["/franchise"]);
  assert.deepEqual(assignedPortals([]),[]);
});
