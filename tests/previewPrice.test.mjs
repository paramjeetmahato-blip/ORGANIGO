import test from "node:test";
import assert from "node:assert/strict";
import {previewPrice} from "../src/admin/utils/previewPrice.mjs";
const v={packQuantity:"500",packUnit:"GRAM",sellingPrice:"110",packagingCharge:"2",bulkPriceTiers:[{minQuantity:"3",price:"105"}]};
test("bulk threshold and GST inclusive of goods only",()=>{
 assert.equal(previewPrice(v,2,null,"",true).unit,11000);
 assert.deepEqual(previewPrice(v,3,{chargeBasis:"PER_KG",charge:"10"},5,true),{unit:10500,goods:31500,packs:600,prep:1500,total:33600,tax:1500});
});
test("piece and pack charges, invalid inputs",()=>{
 const cut={chargeBasis:"PER_PIECE",charge:"1"};
 assert.equal(previewPrice(v,1,cut,"",false),null);
 assert.equal(previewPrice({...v,packQuantity:1,packUnit:"DOZEN"},2,cut,"",false).prep,2400);
 assert.equal(previewPrice(v,3,{...cut,chargeBasis:"PER_PACK"},"",false).prep,300);
 for(const qty of [0,1.5,-1])assert.equal(previewPrice(v,qty,null,"",false),null);
});
