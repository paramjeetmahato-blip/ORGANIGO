const test = require("node:test");
const assert = require("node:assert/strict");
const commerce = require("../config/commerce");
const market = require("../config/marketplace");
const {businessId} = require("../utils/businessId");
const partners = require("../routes/products").stack.find(l=>l.route?.path==="/partners").route.stack.at(-1).handle;

test("discovery limits kitchen profiles to nearby owned branches and excludes preview", async t=>{
  const location={latitude:22.55,longitude:85.8};
  const branch={_id:"a".repeat(24),organizationId:"b".repeat(24),branchType:"OWN",location,deliveryRadiusKm:5};
  t.mock.method(commerce,"store",async()=>({branch}));
  t.mock.method(commerce,"delivery",async()=>({isDeliveryActive:true,hubLatitude:22.55,hubLongitude:85.8}));
  t.mock.method(market,"published",async()=>[
    {...branch,_id:"c".repeat(24),branchType:"FRANCHISE"},
    {...branch,_id:"d".repeat(24),location:{latitude:23,longitude:85}},
    {...branch,_id:"e".repeat(24),branchType:"PARTNER"}
  ]);
  const query=rows=>({select:()=>({lean:async()=>rows})});
  t.mock.method(require("../models/Organization"),"find",()=>query([]));
  const find=t.mock.method(require("../models/KitchenProfile"),"find",()=>query([{branchId:branch._id,services:["MEALS"]}]));
  const res={set(){},json:x=>x};
  const req={query:{discovery:"1",browse:"chaibasa"},get:()=>undefined};
  assert.equal((await partners(req,res)).kitchens,undefined);
  assert.equal(find.mock.callCount(),0);
  req.get=name=>name.endsWith("Lat")?"22.55":"85.8";
  const data=await partners(req,res);
  assert.deepEqual(data.stores,[]);
  assert.deepEqual(data.kitchens,[{storeId:businessId("store",branch._id),services:["MEALS"]}]);
  assert.deepEqual(find.mock.calls[0].arguments[0],{$or:[{branchId:branch._id,organizationId:branch.organizationId}],isActive:true,acceptingOrders:true,acceptsOneTimeOrders:true});
});
