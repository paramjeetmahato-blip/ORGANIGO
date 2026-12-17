import test from "node:test";
import assert from "node:assert/strict";
import {adminTab,adminPath,riderPages} from "../src/admin/routes.mjs";
test("dashboard links round trip and respect branch boundaries",()=>{
  for(const root of ["/partner","/store-admin","/super-admin"]){
    for(const tab of ["dashboard","orders","riders","payments","about"])
      assert.equal(adminTab(root,adminPath(root,tab)),tab);
    assert.equal(adminTab(root,root+"/products/new"),root==="/super-admin"?undefined:"add");
    assert.equal(adminTab(root,root+"/stores"),root==="/super-admin"?"store-admins":undefined);
    assert.equal(adminTab(root,root+"/unknown"),undefined);
  }
  assert.equal(adminTab("/partner","/store-admin/orders"),undefined);
  assert.ok(riderPages.includes("orders/history"));
});
