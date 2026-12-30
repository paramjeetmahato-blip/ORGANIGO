const test=require("node:test");
const assert=require("node:assert/strict");
const router=require("../routes/employeeAccess");
const Member=require("../models/OrganizationMember");
const Organization=require("../models/Organization");
const Branch=require("../models/Branch");
const CityMembership=require("../models/CityMembership");
const handle=router.stack.find(l=>l.route?.path==="/me").route.stack.at(-1).handle;
test("employee scope projects cities for authorized branches only",async t=>{
 const userId="a".repeat(24), org="b".repeat(24), branch="c".repeat(24), other="d".repeat(24);
 const query=rows=>({select(){return this},session(){return this},lean:async()=>rows});
 const member={organizationId:org,userId,role:"CUSTOM",permissionMode:"CUSTOM",status:"ACTIVE",accessScope:"SELECTED_BRANCHES"};
 t.mock.method(Member,"find",()=>query([{...member,branchIds:[other],permissions:[]},{...member,branchIds:[branch],permissions:["VIEW_ORDERS"]}]));
 t.mock.method(CityMembership,"find",()=>query([]));
 t.mock.method(Organization,"find",()=>query([{_id:org}]));
 t.mock.method(Branch,"find",filter=>{
  if(filter._id){
   assert.deepEqual(filter._id.$in,[branch]);
   return query([{_id:branch,address:{city:"Chaibasa"}}]);
  }
  assert.deepEqual(filter.$or[0]._id.$in,[branch]);
  return query([{_id:branch,organizationId:org}]);
 });
 const result=await handle({user:{userId,role:"admin"}},{set(){},json:v=>v});
 assert.equal(result.stores.length,1);
 assert.deepEqual(result.stores[0].permissions,["VIEW_ORDERS"]);
 assert.equal(result.stores[0].city,"Chaibasa");
});
