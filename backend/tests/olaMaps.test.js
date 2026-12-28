const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const {once} = require("node:events");

test("Ola service validates requests, normalizes responses and keeps credentials private",async t=>{
  const app=express();
  app.use(express.json());
  app.use("/api/ola-maps",require("../routes/olaMaps"));
  const server=app.listen(0,"127.0.0.1");
  const previous={...process.env};
  t.after(()=>{
    server.close();
    for(const k of ["OLA_MAPS_API_KEY","OLA_MAPS_RASTER_PATH"]) {
      if(previous[k]===undefined) delete process.env[k];
      else process.env[k]=previous[k];
    }
  });
  await once(server,"listening");
  const localFetch=global.fetch;
  const base="http://127.0.0.1:"+server.address().port+"/api/ola-maps";
  const call=body=>localFetch(base+"/places",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
  const tile=()=>localFetch(base+"/tiles/3/4/2");
  let reply;
  const upstream=t.mock.method(global,"fetch",async()=>reply);
  delete process.env.OLA_MAPS_API_KEY;
  assert.equal((await call({query:"Chaibasa"})).status,503);
  process.env.OLA_MAPS_API_KEY="test-only-secret";
  for(const body of [{lat:null,lng:85},{query:"x"},{query:{}},{lat:100,lng:85}]){
    assert.equal((await call(body)).status,400);
  }
  assert.equal(upstream.mock.callCount(),0);
  const location={lat:22.55,lng:85.8};
  reply=Response.json({predictions:[null,{place_id:"city",description:"Chaibasa",geometry:{location},types:["locality"],secret:"test-only-secret"}]});
  const res=await call({query:"Chaibasa",...location});
  assert.match(res.headers.get("cache-control"),/no-store/);
  assert.deepEqual(await res.json(),[{place_id:"city",name:"Chaibasa",display_name:"Chaibasa",lat:22.55,lon:85.8,approximate:true}]);
  const url=upstream.mock.calls[0].arguments[0];
  assert.equal(url.origin,"https://api.olamaps.io");
  assert.equal(url.pathname,"/places/v1/autocomplete");
  assert.equal(url.searchParams.get("location"),"22.55,85.8");
  reply=Response.json({results:[{formatted_address:"Chaibasa",address_components:[{types:["postal_code"],long_name:"833201"}]}]});
  assert.equal((await (await call(location)).json()).address.postcode,"833201");
  assert.equal(upstream.mock.calls[1].arguments[0].pathname,"/places/v1/reverse-geocode");
  reply=new Response("test-only-secret",{status:403});
  const failure=await call(location);
  assert.equal(failure.status,502);
  assert(!(await failure.text()).includes("test-only-secret"));
  process.env.OLA_MAPS_RASTER_PATH="https://example.org/{z}/{x}/{y}";
  assert.equal((await tile()).status,503);
  process.env.OLA_MAPS_RASTER_PATH="/tiles/test/{z}/{x}/{y}.png";
  reply=new Response("image",{headers:{"content-type":"image/png"}});
  assert.equal((await tile()).status,200);
  assert.equal((await localFetch(base+"/tiles/3/8/2")).status,400);
  const vector=path=>localFetch(base+"/vector?path="+encodeURIComponent(path));
  assert.equal((await vector("/tiles/vector/../secret.json")).status,400);
  assert.equal((await vector("https://example.org/style.json")).status,400);
  reply=Response.json({version:8,sprite:"https://api.olamaps.io/tiles/vector/sprite?api_key=test-only-secret"});
  const style=await vector("/tiles/vector/v1/styles/default-light-standard/style.json");
  assert.equal(style.status,200);
  assert(!(await style.text()).includes("test-only-secret"));
  const directions=body=>localFetch(base+"/directions",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
  assert.equal((await directions({})).status,400);
  reply=Response.json({routes:[{overview_polyline:"abcd",legs:[{distance:500,duration:100,steps:[{instructions:"Turn left"}]}]}]});
  const pin={latitude:22.55,longitude:85.8};
  assert.deepEqual(await (await directions({from:pin,to:{...pin,latitude:22.56}})).json(),
    {meters:500,seconds:100,line:"abcd",steps:["Turn left"]});
  assert.equal(upstream.mock.calls.at(-1).arguments[1].method,"POST");
});
