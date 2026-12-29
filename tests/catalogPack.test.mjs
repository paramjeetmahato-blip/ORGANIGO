import test from "node:test";
import assert from "node:assert/strict";
import {catalogPacks,productForPack,addRoom,packGroup} from "../src/utils/catalogPack.mjs";
import {cartIdentity,cartPayload} from "../src/utils/cartIdentity.mjs";
import {packQuote,withQuantity} from "../src/utils/packQuote.mjs";
const listing={_id:"group",id:"group",name:"Carrot",stock:8,image:"/carrot.jpg",requestedStoreId:"seller-1",packs:[
 {id:"a",unit:"Whole / 500 g",image:"/carrot.jpg",price:40,stock:5},
 {id:"b",unit:"Whole / 1 kg",image:"/carrot.jpg",price:75,stock:2},
 {id:"c",unit:"Chopped / 500 g",price:52,stock:4,cuttingPaise:1200,bulkMin:3,bulkOffPaise:200},
 {id:"d",unit:"Chopped / 1 kg",price:95,stock:0}
]};
test("identical photos never remove valid selectable packs",()=>{
 assert.deepEqual(catalogPacks(listing).map(p=>p.id),["a","b","c","d"]);
 assert.equal(packGroup(listing.packs[2]),"Chopped");
});
test("filters operate on each real pack",()=>{
 assert.deepEqual(catalogPacks(listing,{prep:"Cut",pack:"500 g",stock:"in"}).map(p=>p.id),["c"]);
 assert.deepEqual(catalogPacks(listing,{stock:"out"}).map(p=>p.id),["d"]);
});
test("pack cart payload retains ID and selected seller, not group ID",()=>{
 const p=productForPack(listing,listing.packs[2]);
 assert.equal(cartIdentity(p),"c:seller-1");
 assert.deepEqual(cartPayload({...p,quantity:3}),{productId:"c",storeId:"seller-1",quantity:3});
 assert.equal(p.stock,4);
 assert.equal(p.quantity,"Chopped / 500 g");
 assert.equal(p.image,"/prep/12.jpg");
 assert.equal(p.oldPrice,0);
});
test("quote uses shared bulk calculation with preparation charge included",()=>{
 const p=productForPack(listing,listing.packs[2]);
 assert.equal(packQuote(listing.packs[2],3).total,150);
 assert.equal(packQuote(listing.packs[2],3).fee,36);
 assert.equal(withQuantity(p,3).price,50);
 assert.equal(addRoom(p,3),1);
 assert.equal(addRoom(p,4),0);
 assert.equal(addRoom({stock:500},99),1);
 assert.equal(addRoom({stock:undefined},0),0);
});
