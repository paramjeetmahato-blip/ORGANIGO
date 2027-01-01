"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {inspect,metadata,publicId,safeUrl,namespace,MAX_BYTES}=require("../validators/image");
const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l1sAAAAASUVORK5CYII=","base64");
test("PNG metadata and deterministic content identity",()=>{
 const info=inspect(png);assert.equal(info.width,1);assert.equal(info.height,1);assert.equal(info.format,"png");assert.equal(info.bytes,png.length);assert.match(info.sha256,/^[a-f0-9]{64}$/);assert.deepEqual(inspect(png),info);
});
test("reject SVG, executables, invalid, oversized and truncated source",()=>{
 for(const bytes of [Buffer.from("<svg onload='alert(1)'></svg>"),Buffer.from("MZ".repeat(40)),Buffer.alloc(MAX_BYTES+1),png.subarray(0,25)])assert.throws(()=>inspect(bytes),{statusCode:400});
});
test("reject excess pixels and PNG trailing payload",()=>{
 const b=Buffer.from(png);b.writeUInt32BE(12001,16);
 assert.throws(()=>inspect(b));assert.throws(()=>inspect(Buffer.concat([png,Buffer.from("unsafe")])));
});
test("folder allowlist, no actor/scope injection, unsafe filenames rejected",()=>{
 assert.equal(metadata({folder:"products/harvest",filename:"apple.png"}).alt,"");
 for(const q of [{folder:"../private",filename:"a.png"},{folder:"products/mart",filename:"../x.png"},{folder:"products/mart",filename:"x.png",actor:"fake"},{folder:"products/mart",filename:"x.png",alt:["bad"]}])assert.throws(()=>metadata(q));
});
test("environment namespaces are explicit and separate",()=>{
 const h=inspect(png).sha256;
 assert.notEqual(publicId("testing","homepage/mobile",h),publicId("production","homepage/mobile",h));
 assert.throws(()=>publicId("dev","homepage/mobile",h));
 const original=process.env.MEDIA_NAMESPACE;try{delete process.env.MEDIA_NAMESPACE;assert.throws(namespace,{statusCode:503});process.env.MEDIA_NAMESPACE="testing";assert.equal(namespace(),"testing");}finally{if(original===undefined)delete process.env.MEDIA_NAMESPACE;else process.env.MEDIA_NAMESPACE=original;}
});
test("only fixed Cloudinary delivery host, namespace and identity accepted",()=>{
 const id=publicId("testing","products/harvest",inspect(png).sha256);
 const url="https://res.cloudinary.com/my-cloud/image/upload/v123/"+id+".png";
 assert.equal(safeUrl(url,"my-cloud",id),url);
 for(const bad of [url.replace("https:","http:"),url.replace("res.cloudinary.com","example.com"),url+"?token=x",url.replace("/testing/","/production/"),url.replace("/v123/","/f_auto/")])assert.throws(()=>safeUrl(bad,"my-cloud",id),{statusCode:503});
});
