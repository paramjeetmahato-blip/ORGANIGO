import test from "node:test";
import assert from "node:assert/strict";
import {adminPath,adminTab} from "../src/admin/routes.mjs";
import {canAccessTab} from "../src/admin/utils/employeePermissions.mjs";
import {dispatchRows} from "../src/admin/utils/dispatchQueue.mjs";
test("dispatch and live deliveries are distinct branch pages with order access",()=>{
  for(const [tab,path] of [["dispatch","dispatch"],["tracking","live-deliveries"]]){
    for(const root of ["/store-admin","/franchise","/partner"]){
      assert.equal(adminPath(root,tab),root+"/"+path);
      assert.equal(adminTab(root,root+"/"+path),tab);
    }
    assert.equal(adminTab("/super-admin","/super-admin/"+path),undefined);
    assert.equal(canAccessTab(tab,["VIEW_INVENTORY"]),false);
    assert.equal(canAccessTab(tab,["VIEW_ORDERS"]),true);
  }
});
test("queue is oldest first and skips closed or unrelated orders",()=>{
  const store={_id:"a",organizationId:"org"};
  const row={store:{branchId:"a",organizationId:"org"},status:"Packed",createdAt:"2026-12-21"};
  const first={...row,createdAt:"2026-12-19",status:"Order Placed"};
  const rows=[row,first,{...row,status:"Delivered"},{...row,status:"Cancelled"},{...row,store:null},
    {...row,store:{...row.store,organizationId:"other"}},{...row,store:{...row.store,branchId:"other"}}];
  assert.deepEqual(dispatchRows(rows,store),[first,row]);
  assert.deepEqual(dispatchRows(rows,null),[]);
});
