"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const p=require("../services/orderCostPlan");
const id=n=>n.toString(16).padStart(24,"0");
function fixture(){
 const order={_id:id(1),paymentMethod:"COD",store:{organizationId:id(2),branchId:id(3)},items:[{productId:id(4),quantity:2},{productId:id(4),quantity:1}]};
 const scope=p.identity(order),item=scope.items[0];
 const stock={_id:id(5),organizationId:id(2),branchId:id(3),productId:id(4),stockUnit:"PIECE",variantId:null,financeStockHold:true,financeCostRevision:2,quantityOnHand:7,isActive:true};
 const position={_id:id(5),organizationId:id(2),branchId:id(3),productId:id(4),unit:"PIECE",quantity:7,totalPaise:1001,receiptCount:1,returnCount:1};
 return {order,scope,item,stock,position};
}
test("duplicate order products aggregate before exact paise allocation; cancellation restores original cost",()=>{
 const {scope,item,stock,position}=fixture();
 const {line,next}=p.reserveLine(scope,item,stock,position);
 assert.equal(line.quantity,3); assert.equal(line.amountPaise,429);
 assert.deepEqual(next,{quantity:4,totalPaise:572});
 // Other valid costing activity can alter the average; never recalculate cancellation cost.
 assert.deepEqual(p.releaseLine(scope,item,{...stock,quantityOnHand:8},{...position,quantity:8,totalPaise:900},line),{quantity:11,totalPaise:1329});
});
test("raw preparation uses grams and groups across prepared SKUs",()=>{
 const {order}=fixture();
 order.items=[{productId:id(7),rawProductId:id(4),rawGrams:250,quantity:2},{productId:id(8),rawProductId:id(4),rawGrams:100,quantity:3}];
 assert.deepEqual(p.identity(order).items,[{productId:id(4),unit:"GRAM",quantity:800}]);
});
test("unsupported payment, unscoped order, invalid identity and mixed units fail closed",()=>{
 const {order}=fixture();
 for(const bad of [{...order,paymentMethod:"ONLINE"},{...order,store:{}},{...order,_id:"bad"},{...order,items:[{productId:id(4),quantity:1},{rawProductId:id(4),rawGrams:10,quantity:1}]}])
  assert.throws(()=>p.identity(bad));
});
test("foreign branch, missing value, invalid revision, unit and inactive stock rejected",()=>{
 const {scope,item,stock,position}=fixture();
 for(const bad of [{...stock,branchId:id(9)},{...stock,quantityOnHand:6},{...stock,financeCostRevision:7},{...stock,financeStockHold:false},{...stock,stockUnit:"GRAM"},{...stock,isActive:false},{...stock,variantId:id(9)}])
  assert.throws(()=>p.reserveLine(scope,item,bad,position));
 assert.throws(()=>p.reserveLine(scope,item,stock,null));
 assert.throws(()=>p.reserveLine(scope,{...item,quantity:8},stock,position));
});
test("release rejects wrong product, original amount, quantity and inventory identity",()=>{
 const {scope,item,stock,position}=fixture(),{line}=p.reserveLine(scope,item,stock,position);
 for(const bad of [{...line,inventoryId:id(9)},{...line,productId:id(9)},{...line,unit:"GRAM"},{...line,quantity:4},{...line,amountPaise:-1}])
  assert.throws(()=>p.releaseLine(scope,item,stock,position,bad));
});
test("final stock takes every paise; zero allocation and total overflow handled",()=>{
 const {scope,item,stock,position}=fixture();
 const a=p.reserveLine(scope,{...item,quantity:7},stock,position);
 assert.equal(a.line.amountPaise,1001);assert.deepEqual(a.next,{quantity:0,totalPaise:0});
 assert.equal(p.reserveLine(scope,item,stock,{...position,totalPaise:1}).line.amountPaise,0);
 assert.throws(()=>p.total([{amountPaise:Number.MAX_SAFE_INTEGER},{amountPaise:1}]));
});
