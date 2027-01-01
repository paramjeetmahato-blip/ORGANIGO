"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),express=require("express");
const authPath=require.resolve("../../../middleware/auth");
const modelPath=require.resolve("../models/MediaAsset");
const servicePath=require.resolve("../services/assets");
// These are middleware-contract tests, not actual JWT/session integration tests.
require.cache[authPath]={id:authPath,filename:authPath,loaded:true,exports:{
 protect(req,res,next){if(!req.get("x-test-role"))return res.sendStatus(401);req.user={role:req.get("x-test-role"),portal:req.get("x-test-portal"),userId:"111111111111111111111111"};next();},
 authorize(...roles){return(req,res,next)=>roles.includes(req.user.role)?next():res.sendStatus(403);}
}};
require.cache[modelPath]={id:modelPath,filename:modelPath,loaded:true,exports:{}};
let uploads=0;
require.cache[servicePath]={id:servicePath,filename:servicePath,loaded:true,exports:{
 upload:async()=>{uploads++;throw Object.assign(Error("Test blocked upload"),{statusCode:400});}
}};
const router=require("../routes/media");
test("administrative media routes deny unauthorized callers and non-Super-Admin portal; no deletion",async t=>{
 const app=express();app.use(express.json());app.use("/media",router);
 const server=await new Promise(r=>{const s=app.listen(0,"127.0.0.1",()=>r(s));});
 t.after(()=>new Promise(r=>server.close(r)));
 const base="http://127.0.0.1:"+server.address().port+"/media";
 const auth=(role,portal="super-admin")=>({"x-test-role":role,"x-test-portal":portal});
 assert.equal((await fetch(base)).status,401);
 for(const role of ["admin","customer","rider","partner"]){
   assert.equal((await fetch(base,{headers:auth(role)})).status,403);
   assert.equal((await fetch(base+"/upload",{method:"POST",headers:{...auth(role),"Content-Type":"application/octet-stream"},body:Buffer.alloc(24)})).status,403);
 }
 assert.equal((await fetch(base,{headers:auth("superadmin","operations")})).status,403);
 assert.equal((await fetch(base+"/111111111111111111111111",{method:"DELETE",headers:auth("superadmin")})).status,404);
 assert.equal((await fetch(base+"/upload",{method:"POST",headers:{...auth("superadmin"),"Content-Type":"application/json"},body:"{}"})).status,400);
 assert.equal(uploads,0);
});
