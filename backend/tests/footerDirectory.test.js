const test=require("node:test");
const assert=require("node:assert/strict");
const {serviceCities,growCards}=require("../utils/footerDirectory");
const settings={storeCode:"CHAIBASA_MAIN",isDeliveryActive:true,deliveryRadiusKm:10,hubLatitude:22.5,hubLongitude:85.8};
const branch={address:{city:"Jamshedpur",state:"Jharkhand"},deliveryRadiusKm:5,location:{latitude:22.8,longitude:86.2}};
test("service cities deduplicate validated service areas and preserve configured legacy hub",()=>{
  assert.deepEqual(serviceCities(settings,[branch,branch],{legacyHub:true}),["Chaibasa, Jharkhand","Jamshedpur, Jharkhand"]);
  assert.deepEqual(serviceCities(settings,[branch]),["Jamshedpur, Jharkhand"]);
  assert.deepEqual(serviceCities({...settings,isDeliveryActive:false},[branch],{legacyHub:true}),[]);
  assert.deepEqual(serviceCities(settings,[{...branch,deliveryRadiusKm:0}]),[]);
});
test("grow images must come from enabled published CMS sections on approved media host",()=>{
  const record={slug:"partner",publishedAt:new Date(),published:{sections:[{enabled:false,image:"https://res.cloudinary.com/demo/image/upload/hidden"},{image:"https://res.cloudinary.com/demo/image/upload/approved",altText:"Shop owner"}]}};
  assert.deepEqual(growCards([record,{...record,slug:"careers",publishedAt:null}]),{partner:{image:"https://res.cloudinary.com/demo/image/upload/approved",altText:"Shop owner"}});
  assert.deepEqual(growCards([{...record,published:{sections:[{image:"https://example.com/fake"}]}}]),{});
});
