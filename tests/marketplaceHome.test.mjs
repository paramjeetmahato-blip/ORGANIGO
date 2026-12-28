import test from "node:test";
import assert from "node:assert/strict";
import {canteenItems,outlets} from "../src/utils/marketplaceHome.mjs";
const storeId="STR-"+"A".repeat(24);
const other="STR-"+"B".repeat(24);
test("only matching open own kitchen services can populate canteen menus",()=>{
  const directory={kitchens:[{storeId,services:["SCHOOL_TIFFIN"]}]};
  const base={storeId,category:"School Tiffin",shelf:"Kitchen",stock:4};
  const rows=[base,{...base,isPartner:true},{...base,stock:0},{...base,category:"Office lunch"},{...base,storeId:other}];
  assert.deepEqual(canteenItems(directory,rows),[base]);
  assert.deepEqual(canteenItems(directory,rows,"OFFICE_LUNCH"),[]);
  assert.deepEqual(canteenItems({...directory,preview:true},rows),[]);
});
test("discovery keeps overlapping sellers distinct and excludes other locations",()=>{
  const shops=[storeId,other].map(id=>({storeId:id,isPartner:true,listings:[{category:"Meals"}]}));
  assert.equal(outlets({stores:shops},[],true).length,2);
  assert.equal(outlets({stores:shops},[],false).length,0);
  const selected={stores:[shops[0]]};
  assert.deepEqual(outlets(selected,[],true).map(s=>s.storeId),[storeId]);
  assert.deepEqual(outlets({...selected,preview:true},[],true),[]);
  assert.deepEqual(outlets({stores:[{storeId,isPartner:true}]},[{storeId:other,isPartner:true,stock:3,shelf:"Mart"}],false),[]);
});
