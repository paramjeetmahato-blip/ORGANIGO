"use strict";
// In-process provider/database doubles, never real Cloudinary or MongoDB.
const test=require("node:test");
const assert=require("node:assert/strict");
const crypto=require("node:crypto");
const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l1sAAAAASUVORK5CYII=","base64");
const assetPath=require.resolve("../models/MediaAsset");
const cloudPath=require.resolve("../../../utils/cloudProductImages");
const sdk=require("cloudinary").v2;
const rows=new Map();
let uploads=0,mode="ok";
const remote=new Map();
let verifiedUrls=[];
const rowKey=q=>q.namespace+":"+q.sha256;
const model={
 init:async()=>{},
 collection:{indexes:async()=>[{key:{namespace:1,sha256:1},unique:true}]},
 findOneAndUpdate:async(q,u)=>{
  if(u.$setOnInsert){const key=rowKey(q);if(!rows.has(key))rows.set(key,{...u.$setOnInsert,_id:crypto.randomUUID()});return rows.get(key);}
  const row=[...rows.values()].find(r=>r._id===q._id&&r.state===q.state&&r.namespace===q.namespace);
  if(!row)return null;Object.assign(row,u.$set);row.history=[u.$push.history];return row;
 },
 findOne:async q=>[...rows.values()].find(r=>Object.entries(q).every(([k,v])=>r[k]===v))||null
};
require.cache[assetPath]={id:assetPath,filename:assetPath,loaded:true,exports:model};
require.cache[cloudPath]={id:cloudPath,filename:cloudPath,loaded:true,exports:{configureCloudinary(){}}};
const oldUpload=sdk.uploader.upload,oldLookup=sdk.api.resource,oldFetch=global.fetch;
function provider(id){return {public_id:id,resource_type:"image",type:"upload",format:"png",width:1,height:1,bytes:png.length,secure_url:"https://res.cloudinary.com/mock-cloud/image/upload/v1/"+id+".png"};}
sdk.uploader.upload=async(_,options)=>{
 uploads++;assert.equal(options.overwrite,false);assert.equal(options.resource_type,"image");
 if(mode==="failure")throw Object.assign(Error("secret-provider-message"),{http_code:500});
 const result=provider(options.public_id);remote.set(options.public_id,result);return result;
};
sdk.api.resource=async id=>{
 if(mode==="lookup-failure")throw Object.assign(Error("provider secret"),{http_code:401});
 if(mode==="nested-denied")throw {error:{http_code:401,message:"provider secret"}};
 if(mode==="nested-rate")throw {error:{http_code:429,message:"provider secret"}};
 if(mode==="conflicting")throw {http_code:401,error:{http_code:404,message:"provider secret"}};
 if(mode==="network")throw Error("provider secret");
 if(mode==="nested-missing"&&!remote.has(id))throw {error:{http_code:404,message:"not found"}};
 if(mode==="existing")remote.set(id,provider(id));
 if(!remote.has(id))throw Object.assign(Error("missing"),{http_code:404});
 const result=remote.get(id);
 return mode==="metadata-mismatch"?{...result,bytes:result.bytes+1}:result;
};
global.fetch=async url=>{
 verifiedUrls.push(url);
 assert.match(url,/\/image\/upload\/fl_original\/v1\/organigo\//);
 const wrong=Buffer.from(png);wrong[wrong.length-1]^=1;
 return new Response(mode==="mismatch"?wrong:png,{headers:{"Content-Type":"image/png"}});
};
const prevNamespace=process.env.MEDIA_NAMESPACE,prevCloud=process.env.CLOUDINARY_CLOUD_NAME;
process.env.MEDIA_NAMESPACE="testing";process.env.CLOUDINARY_CLOUD_NAME="mock-cloud";
const {upload}=require("../services/assets");
test.after(()=>{sdk.uploader.upload=oldUpload;sdk.api.resource=oldLookup;global.fetch=oldFetch;if(prevNamespace===undefined)delete process.env.MEDIA_NAMESPACE;else process.env.MEDIA_NAMESPACE=prevNamespace;if(prevCloud===undefined)delete process.env.CLOUDINARY_CLOUD_NAME;else process.env.CLOUDINARY_CLOUD_NAME=prevCloud;});
const meta={folder:"products/harvest",filename:"apple.png"},actor="111111111111111111111111";
test("provider failure leaves one pending record; retry verifies and publishes",async()=>{
 mode="failure";await assert.rejects(upload(png,meta,actor),{statusCode:503});
 assert.equal(rows.size,1);assert.equal([...rows.values()][0].state,"PENDING");
 const before=uploads;mode="existing";const done=await upload(png,meta,actor);
 assert.equal(uploads,before,"existing asset recovered without reupload");
 assert.equal(done.asset.state,"READY");assert.equal(done.duplicate,false);
 assert.match(done.asset.secureUrl,/organigo\/testing\/products\/harvest/);
 assert.equal(done.asset.history.length,1);
 assert.ok(!done.asset.secureUrl.includes("fl_original"));
 assert.equal(verifiedUrls.length,1);
});
test("same hash in another folder reuses registered asset without uploading twice",async()=>{
 const before=uploads;
 const result=await upload(png,{folder:"products/mart",filename:"same.png"},actor);
 assert.equal(result.duplicate,true);assert.equal(result.asset.folder,meta.folder);assert.equal(uploads,before);assert.equal(rows.size,1);
});
test("separate environment and corrupted CDN response fail closed",async()=>{
 process.env.MEDIA_NAMESPACE="production";mode="mismatch";
 await assert.rejects(upload(png,meta,actor),{statusCode:503});
 const row=[...rows.values()].find(r=>r.namespace==="production");assert.equal(row.state,"PENDING");assert.equal(row.secureUrl,undefined);
 const before=uploads;mode="ok";const done=await upload(png,meta,actor);assert.equal(uploads,before);assert.equal(done.asset.state,"READY");assert.match(done.asset.secureUrl,/organigo\/production\//);assert.equal(rows.size,2);
});

test("lookup failure cannot trigger upload or publish",async()=>{
 process.env.MEDIA_NAMESPACE="testing";mode="lookup-failure";
 const next=Buffer.from(png);next[next.length-1]^=1;
 const before=uploads;
 await assert.rejects(upload(next,meta,actor),{statusCode:503});
 assert.equal(uploads,before);
 const pending=[...rows.values()].find(r=>r.sha256===crypto.createHash("sha256").update(next).digest("hex"));
 assert.equal(pending.state,"PENDING");
});
test("original provider size mismatch rejects before CDN or registration",async()=>{
 process.env.MEDIA_NAMESPACE="testing";mode="metadata-mismatch";
 const next=Buffer.from(png);next[next.length-2]^=1;
 // Use a known existing asset for the same content identity.
 const hash=crypto.createHash("sha256").update(next).digest("hex");
 const id="organigo/testing/"+meta.folder+"/"+hash;
 remote.set(id,provider(id));
 const before=verifiedUrls.length;
 await assert.rejects(upload(next,meta,actor),{statusCode:503});
 assert.equal(verifiedUrls.length,before);
 assert.equal([...rows.values()].find(r=>r.sha256===hash).state,"PENDING");
});

test("nested SDK 404 permits deterministic first upload; other errors fail closed",async()=>{
 process.env.MEDIA_NAMESPACE="testing";
 rows.clear();remote.clear();
 const before=uploads;
 for(const [m,expected] of [["nested-denied","HTTP 401"],["nested-rate","HTTP 429"],["conflicting","network or provider error"],["network","network or provider error"]]){
   mode=m;
   await assert.rejects(upload(png,meta,actor),e=>e.statusCode===503&&e.message.includes(expected)&&!e.message.includes("provider secret"));
   assert.equal(uploads,before);
   assert.equal([...rows.values()][0].state,"PENDING");
 }
 mode="nested-missing";
 const result=await upload(png,meta,actor);
 assert.equal(uploads,before+1);
 assert.equal(result.asset.state,"READY");
 assert.equal(rows.size,1);
});
