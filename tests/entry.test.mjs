import test from 'node:test';
import assert from 'node:assert/strict';
import {department,isShop,showLanding,modes,modeFor,partnerStores} from '../src/utils/entry.mjs';
test('Corporate root shows landing on every visit and preserves shopping deep links',()=>{
  const root={pathname:'/',key:'default'};
  assert.equal(showLanding(root,true,false),true);
  assert.equal(showLanding(root,false,false),true);
  assert.equal(showLanding(root,false,true),true);
  assert.equal(showLanding({...root,key:'returned'}),true);
  assert.equal(showLanding({...root,hash:'#departments'}),true);
  for(const patch of [{pathname:'/cart'},{pathname:'/checkout'},{pathname:'/account'},{hash:'#invite'},{state:{openAccountDrawer:true}},...modes.map(m=>({pathname:m.to}))])
    assert.equal(showLanding({...root,...patch},false,false),false);
});

test("service links and category mapping",()=>{
  for(const m of modes) {
    assert.equal(department(m.to).name,m.name);
    assert.equal(department("/",m.name).name,m.name);
    assert.ok(isShop(m.to+"/"));
  }
  assert.ok(isShop("/shop"));
  assert.equal(isShop("/cart"),false);
  for(const c of ["Fruits & Vegetables","Custom Cutting"]) assert.equal(modeFor(c,"Grocery"),"Fresh");
  assert.equal(modeFor("Salads","Fresh Cut & Salads"),"Kitchen");
  assert.equal(modeFor("Lunch","Grocery"),"Kitchen");
  assert.equal(modeFor("School Tiffin","School Tiffin"),"Kitchen");
  assert.equal(modeFor("Dairy","Grocery"),"Mart");
});
test("only available partner sellers are listed once",()=>{
  const row={storeId:"one",storeName:"A",stock:1,isPartner:true};
  assert.deepEqual([...partnerStores([row,row,{...row,storeId:"two",stock:0},{...row,storeId:"three",isPartner:false},{...row,storeId:"four",isActive:false}])],[["one","A"]]);
});

test('Catalogue department names match shopping tabs',()=>{
  for(const category of ['Lunch','Kitchen Meals','Restaurant Meals','School Tiffin']) assert.equal(modeFor(category,'Grocery'),'Kitchen');
  for(const category of ['Fresh Fruits','Fresh Vegetables']) assert.equal(modeFor(category,'Grocery'),'Fresh');
  assert.equal(modeFor('Dairy','Grocery'),'Mart');
});

test("Legacy department URLs, preparation and tracked entry",()=>{
  for(const [path,label] of [["/food","Kitchen"],["/market/","Mart"]])assert.equal(department(path).name,label);
  for(const name of ["Salads & Juices","Fresh Juice","Salads","Kitchen"])assert.equal(modeFor(name),"Kitchen");
  assert.equal(modeFor("Fresh Cut Vegetables"),"Fresh");
  for(const search of ["?utm_source=instagram&srsltid=test","?gclid=test","?utm_campaign=x&category=Dairy"]){
    assert.equal(showLanding({pathname:"/",key:"default",search},false,false),!search.includes("category"));
  }
});

test("Chaibasa category routes stay within their department",()=>{
  for(const name of ["Fruits","Vegetables","Fresh Cut","Fruits & Vegetables"]) assert.equal(modeFor(name),"Fresh");
  for(const name of ["School Tiffin","Salads & Juices"]) assert.equal(modeFor(name),"Kitchen");
  for(const name of ["Snacks","Bakery","Dairy","Atta, Rice & Dal","Beverages"]) assert.equal(modeFor(name),"Mart");
});
