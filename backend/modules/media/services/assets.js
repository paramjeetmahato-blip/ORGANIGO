"use strict";
const cloudinary=require("cloudinary").v2;
const crypto=require("node:crypto");
const Asset=require("../models/MediaAsset");
const {configureCloudinary}=require("../../../utils/cloudProductImages");
const {inspect,metadata,namespace,publicId,safeUrl,error}=require("../validators/image");
let indexPromise;
// Admin API errors may nest HTTP status under error.http_code.
function providerStatus(e){
  const codes=[e?.http_code,e?.error?.http_code].filter(v=>v!==undefined&&v!==null);
  if(!codes.length||codes.some(v=>!/^\d{3}$/.test(String(v))))return null;
  const values=codes.map(Number);
  return values.every(v=>v===values[0]&&v>=400&&v<=599)?values[0]:null;
}
async function indexes(){
  if(!indexPromise)indexPromise=Asset.init().then(async()=>{
    const all=await Asset.collection.indexes();
    if(!all.some(i=>i.unique&&Object.keys(i.key).length===2&&i.key.namespace===1&&i.key.sha256===1&&!i.sparse&&!i.partialFilterExpression))throw error("Media indexes unavailable.",503);
  }).catch(e=>{indexPromise=null;throw e;});
  return indexPromise;
}
async function upload(buffer,query,actor){
  const info=inspect(buffer),meta=metadata(query),n=namespace();
  configureCloudinary();
  const cloud=process.env.CLOUDINARY_CLOUD_NAME?.trim();
  if(!/^[a-zA-Z0-9_-]{1,100}$/.test(cloud||""))throw error("Invalid configured cloud name.",503);
  await indexes();
  const key={namespace:n,sha256:info.sha256};
  let row;
  try{
    row=await Asset.findOneAndUpdate(key,{$setOnInsert:{...info,...meta,...key,scope:"GLOBAL",cloudName:cloud,publicId:publicId(n,meta.folder,info.sha256),uploadedBy:actor,state:"PENDING",archived:false}},{upsert:true,new:true,runValidators:true,setDefaultsOnInsert:true});
  }catch(e){
    if(e?.code!==11000)throw e;
    row=await Asset.findOne(key);
  }
  if(!row)throw error("Upload reservation unavailable.",503);
  if(row.cloudName!==cloud)throw error("Media reservation belongs to another configured cloud. Review environment.",503);
  if(row.state==="READY"){safeUrl(row.secureUrl,cloud,row.publicId);return {asset:row,duplicate:true};}
  let result;
  const id=row.publicId;
  const lookup=()=>cloudinary.api.resource(id,{resource_type:"image",type:"upload"});
  // Recover existing assets before attempting upload. Only a confirmed 404
  // permits the deterministic, non-overwriting upload path.
  try{result=await lookup();}
  catch(e){
    const status=providerStatus(e);
    if(status!==404)throw error("Cloud image lookup failed ("+(status?"HTTP "+status:"network or provider error")+"). Retry safely; no upload attempted.",503);
  }
  if(!result){
    try{
      result=await cloudinary.uploader.upload("data:image/"+(info.format==="jpg"?"jpeg":info.format)+";base64,"+buffer.toString("base64"),{
        public_id:id,resource_type:"image",type:"upload",overwrite:false,unique_filename:false,timeout:30000,tags:["organigo","central-media",n]
      });
    }catch(e){
      if(providerStatus(e)!==409){const status=providerStatus(e);throw error("Cloud upload failed"+(status>=400&&status<=599?" (HTTP "+status+")":" (network or provider error)")+". Retry the same file safely.",503);}
    }
    // Upload may return an incomplete response for an already-existing ID.
    if(!result?.secure_url||!result.resource_type||!result.type||!Number.isInteger(result.bytes)){
      try{result=await lookup();}
      catch{throw error("Cloud image lookup failed. Retry the same file safely.",503);}
    }
  }
  if(result.public_id!==id||result.resource_type!=="image"||result.type!=="upload"||
    !Number.isInteger(result.bytes)||result.bytes!==info.bytes||
    !Number.isInteger(result.width)||!Number.isInteger(result.height)||result.width!==info.width||result.height!==info.height||
    !(result.format===info.format||(info.format==="jpg"&&result.format==="jpeg")))throw error("Cloud image metadata verification failed. Original retained.",503);
  const url=safeUrl(result.secure_url,cloud,id);
  // A provider may return an existing asset after a previous uncertain upload.
  // Default CDN optimization can change delivered bytes even with no visible
  // transform in the URL. Cloudinary's documented fl_original flag retrieves
  // the unoptimized asset. Derive it only from the validated delivery URL.
  // Keep the normal optimized URL in the registry, never the verification URL.
  const originalUrl=url.replace("/image/upload/","/image/upload/fl_original/");
  // Verify the exact original bytes before exposing the delivery URL.
  try{
    const response=await fetch(originalUrl,{redirect:"error",signal:AbortSignal.timeout(30000)});
    if(!response.ok||!response.body||!/^image\//i.test(response.headers.get("content-type")||""))throw error("CDN original response failed (HTTP "+response.status+").",503);
    const digest=crypto.createHash("sha256");let count=0;
    for await(const chunk of response.body){count+=chunk.length;if(count>info.bytes)throw error("CDN original byte length differs from source.",503);digest.update(chunk);}
    if(count!==info.bytes||digest.digest("hex")!==info.sha256)throw error("CDN original SHA-256 or byte length differs from source.",503);
  }catch(e){if(e?.statusCode===503)throw e;throw error("CDN original network verification failed. Retry safely; local source is unchanged.",503);}
  // The durable reservation survives a timeout or DB failure. Never destroy an
  // asset with uncertain ownership; a retry resolves the same deterministic ID.
  const updated=await Asset.findOneAndUpdate({_id:row._id,namespace:n,state:"PENDING"},{
    $set:{state:"READY",secureUrl:url},
    $push:{history:{action:"UPLOADED",actor,at:new Date()}}
  },{new:true,runValidators:true});
  return {asset:updated||await Asset.findOne({_id:row._id,namespace:n,state:"READY"}),duplicate:!updated};
}
module.exports={upload,indexes};
