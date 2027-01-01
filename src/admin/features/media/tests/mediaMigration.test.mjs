import test from "node:test";
import assert from "node:assert/strict";
import {createHash,webcrypto} from "node:crypto";
import {readFileSync} from "node:fs";
import {selectedFiles,verifyFile,verifiedAsset,readRegistry} from "../utils/mediaMigration.mjs";
const plan=JSON.parse(readFileSync(new URL("../data/migrationPlan.json",import.meta.url)));
const row=plan[0];
const id="organigo/testing/"+row.folder+"/"+row.sha256;
const asset={_id:"a".repeat(24),namespace:"testing",state:"READY",archived:false,sha256:row.sha256,bytes:row.bytes,folder:row.folder,publicId:id,cloudName:"testcloud",format:"webp",secureUrl:"https://res.cloudinary.com/testcloud/image/upload/v123/"+id+".webp"};
test("fixed approved candidates, unique hashes, local paths and sizes",()=>{
 assert.equal(plan.length,76);assert.equal(new Set(plan.map(r=>r.sha256)).size,76);
 assert.equal(plan.reduce((a,r)=>a+r.bytes,0),4965199);
 assert.ok(plan.every(r=>/^(public\/(categories|prep|services)\/[^/]+|src\/assets\/hero\.png)$/.test(r.path)&&r.bytes<=5242880));
});
test("public selection must retain paths and reject incorrect directory",()=>{
 const file={name:"baby-care.webp",webkitRelativePath:row.path};
 assert.equal(selectedFiles([file],"public").get(row.path),file);
 assert.throws(()=>selectedFiles([{name:"foo",webkitRelativePath:"categories/foo"}],"public"));
});
test("verify size and original hash, fail before upload",async()=>{
 const b=Buffer.from("hello");const r={path:"file",bytes:b.length,sha256:createHash("sha256").update(b).digest("hex")};
 assert.ok(await verifyFile(new Blob([b]),r,webcrypto));
 await assert.rejects(verifyFile(new Blob(["other"]),r,webcrypto),/Content changed/);
 await assert.rejects(verifyFile(null,r,webcrypto),/Missing/);
});
test("only verified testing assets and matching folder/identity accepted",()=>{
 assert.equal(verifiedAsset(row,asset).publicId,id);
 for(const change of [{archived:true},{state:"PENDING"},{namespace:"production"},{bytes:1},{folder:"products/mart"},{secureUrl:"https://example.org/x"},{secureUrl:asset.secureUrl+"?x=1"}])assert.throws(()=>verifiedAsset(row,{...asset,...change}));
});
test("registry reads all pages and rejects inconsistent or foreign results",async()=>{
 const a2={...asset,sha256:"b".repeat(64)};
 const request=async path=>({namespace:"testing",page:path.endsWith("1")?1:2,pages:2,total:2,assets:[path.endsWith("1")?asset:a2]});
 assert.equal((await readRegistry(request)).size,2);
 await assert.rejects(readRegistry(async()=>({namespace:"production"})));
 await assert.rejects(readRegistry(async path=>({...await request(path),assets:[asset]})),/inconsistent/);
});
