import test from "node:test";
import assert from "node:assert/strict";
import {adminPath,adminTab} from "../src/admin/routes.mjs";
import {canAccessTab} from "../src/admin/utils/employeePermissions.mjs";

test("owner links resolve only inside the owner portal",()=>{
  for(const key of ["customers","offers","analytics","monitoring","subscriptions"]){
    const path=adminPath("/super-admin",key);
    assert.equal(adminTab("/super-admin",path),key);
    assert.equal(adminTab("/admin",path.replace("/super-admin","/admin")),undefined);
    assert.equal(canAccessTab(key,[],false),false);
    assert.equal(canAccessTab(key,[],true),true);
  }
});
