"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {allocate,restore,displayRate,groupOrderQuantities}=require("../services/inventoryValuation");
test("Exact weighted-average cost uses integer paise and final outbound takes residual",()=>{
 const a=allocate(3,100,1),b=allocate(a.remaining.quantity,a.remaining.totalPaise,1),c=allocate(b.remaining.quantity,b.remaining.totalPaise,1);
 assert.deepEqual([a.allocation.amountPaise,b.allocation.amountPaise,c.allocation.amountPaise],[33,33,34]);
 assert.deepEqual(c.remaining,{quantity:0,totalPaise:0});
 const max=Number.MAX_SAFE_INTEGER,out=allocate(max,max-1,max-2);
 assert.equal(BigInt(out.allocation.amountPaise)+BigInt(out.remaining.totalPaise),BigInt(max-1));
 assert.equal(out.remaining.quantity,2);
});
test("Cancellation restores original reservation value after a later incoming cost change",()=>{
 const original=allocate(10,1001,3);
 const nextQuantity=original.remaining.quantity+5,nextCost=original.remaining.totalPaise+1178;
 const restored=restore(nextQuantity,nextCost,original.allocation);
 assert.deepEqual(restored,{quantity:15,totalPaise:2179});
 assert.notEqual(original.allocation.amountPaise,allocate(nextQuantity,nextCost,3).allocation.amountPaise);
 const tiny=allocate(100,1,1);assert.equal(tiny.allocation.amountPaise,0);
 assert.deepEqual(restore(0,0,tiny.allocation),{quantity:1,totalPaise:0});
});
test("Cost allocation and cancellation reject malformed, negative, fractional and overflow balances",()=>{
 for(const args of [[0,1,1],[1,-1,1],[1,100,2],[1,100,0],[1,100,0.5],[2,1.5,1],[2,"100",1],[Number.MAX_SAFE_INTEGER+1,10,1]])assert.throws(()=>allocate(...args));
 assert.throws(()=>restore(Number.MAX_SAFE_INTEGER,1,{quantity:1,amountPaise:1}));
 assert.throws(()=>restore(1,Number.MAX_SAFE_INTEGER,{quantity:1,amountPaise:1}));
 assert.throws(()=>restore(0,0,{quantity:0,amountPaise:1}));
});
test("Display rate scales base units exactly without changing carrying value",()=>{
 assert.deepEqual(displayRate(3000,68280,"GRAM"),{unit:"kg",paise:"22760"});
 assert.deepEqual(displayRate(3,100,"PIECE"),{unit:"piece",paise:"33"});
 assert.deepEqual(displayRate(125,25,"MILLILITRE"),{unit:"litre",paise:"200"});
 assert.deepEqual(displayRate(0,0,"PIECE"),{unit:"piece",paise:null});
 assert.throws(()=>displayRate(0,1,"GRAM"));
 assert.throws(()=>displayRate(1,1,"KG"));
});
test("Order grouping combines prepared variants using raw base quantities and rejects ambiguity",()=>{
 const a="a".repeat(24),b="b".repeat(24),c="c".repeat(24);
 const items=[{productId:b,quantity:2},{productId:c,rawProductId:a,rawGrams:300,quantity:2},{productId:c,rawProductId:a,rawGrams:250,quantity:1},{productId:b,quantity:1}];
 assert.deepEqual(groupOrderQuantities(items),[{productId:a,unit:"GRAM",quantity:850},{productId:b,unit:"PIECE",quantity:3}]);
 for(const rows of [[],[{productId:a,quantity:1.5}],[{productId:a,quantity:2,rawGrams:3}],
  [{rawProductId:a,rawGrams:0,quantity:1}],[{rawProductId:a,rawGrams:Number.MAX_SAFE_INTEGER,quantity:2}],
  [{rawProductId:a,rawGrams:3,quantity:1},{productId:a,quantity:1}],[{productId:"bad",quantity:1}]])assert.throws(()=>groupOrderQuantities(rows));
});
