"use strict";
const crypto = require("node:crypto");
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_PIXELS = 24_000_000;
const FOLDERS = Object.freeze([
  "branding/logos","branding/banners","homepage/desktop","homepage/mobile",
  "categories/harvest","categories/feast","categories/mart",
  "products/harvest","products/feast","products/mart","preparation/cut-fruits",
  "preparation/cut-vegetables","preparation/peeled-products","restaurants","canteen",
  "partners","stores","subscriptions","offers","daily-plus","about","hygiene","website-content"
]);
function error(message,statusCode=400){return Object.assign(new Error(message),{statusCode});}
function inspect(buffer){
  if(!Buffer.isBuffer(buffer)||buffer.length<24||buffer.length>MAX_BYTES)throw error("Image must be between 24 bytes and 5 MB.");
  let format,width,height;
  if(buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&buffer.readUInt32BE(8)===13&&buffer.toString("ascii",12,16)==="IHDR"){
    format="png";width=buffer.readUInt32BE(16);height=buffer.readUInt32BE(20);
    let pos=8,ended=false,data=false;
    while(pos+12<=buffer.length){
      const length=buffer.readUInt32BE(pos),tag=buffer.toString("ascii",pos+4,pos+8);
      if(length>buffer.length-pos-12||tag==="acTL"||tag==="fdAT"||tag==="fcTL")throw error("Invalid or animated PNG.");
      pos+=length+12;
      if(tag==="IDAT")data=true;
      if(tag==="IEND"){ended=length===0&&pos===buffer.length;break;}
    }
    if(!ended||!data)throw error("Incomplete PNG content.");
  }else if(buffer.toString("ascii",0,4)==="RIFF"&&buffer.toString("ascii",8,12)==="WEBP"&&buffer.readUInt32LE(4)+8===buffer.length){
    format="webp";
    const tag=buffer.toString("ascii",12,16);
    const chunk=buffer.readUInt32LE(16);
    if(chunk+20>buffer.length)throw error("Invalid WebP content.");
    if(tag==="VP8X"&&chunk>=10&&buffer.length>=30){
      if(buffer[20]&2)throw error("Animated images are not supported.");
      width=1+buffer.readUIntLE(24,3);height=1+buffer.readUIntLE(27,3);
    }else if(tag==="VP8L"&&chunk>=5&&buffer[20]===47){
      const bits=buffer.readUInt32LE(21);width=(bits&16383)+1;height=((bits>>>14)&16383)+1;
    }else if(tag==="VP8 "&&chunk>=10&&buffer.subarray(23,26).equals(Buffer.from([157,1,42]))){
      width=buffer.readUInt16LE(26)&16383;height=buffer.readUInt16LE(28)&16383;
    }
  }else if(buffer[0]===255&&buffer[1]===216&&buffer[2]===255&&buffer.at(-2)===255&&buffer.at(-1)===217){
    format="jpg";
    let i=2;
    while(i+3<buffer.length){
      if(buffer[i++]!==255)break;
      while(buffer[i]===255)i++;
      const marker=buffer[i++];
      if(marker===217||marker===218)break;
      if(marker===1||(marker>=208&&marker<=215))continue;
      if(i+2>buffer.length)break;
      const len=buffer.readUInt16BE(i);
      if(len<2||i+len>buffer.length)break;
      if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(marker)&&len>=8){
        height=buffer.readUInt16BE(i+3);width=buffer.readUInt16BE(i+5);break;
      }
      i+=len;
    }
  }
  if(!format||!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>12000||height>12000||width*height>MAX_PIXELS)throw error("Unsupported or oversized image. Use static JPEG, PNG or WebP (max 24 megapixels).");
  return {format,width,height,bytes:buffer.length,sha256:crypto.createHash("sha256").update(buffer).digest("hex")};
}
function metadata(query){
  if(!query||Object.keys(query).some(k=>!["folder","filename","alt"].includes(k)))throw error("Invalid upload parameters.");
  if(!FOLDERS.includes(query.folder))throw error("Choose a supported public-media folder.");
  const filename=query.filename,alt=query.alt??"";
  if(typeof filename!=="string"||!filename.trim()||filename.length>180||/[\\/\x00-\x1f\x7f]/.test(filename)||/^(?:\.|~)/.test(filename))throw error("Invalid filename.");
  if(typeof alt!=="string"||alt.length>250||/[\x00-\x1f\x7f]/.test(alt))throw error("Invalid alt text.");
  return {folder:query.folder,originalFilename:filename.trim(),alt:alt.trim()};
}
function namespace(){
  const n=process.env.MEDIA_NAMESPACE;
  if(!["testing","production"].includes(n))throw error("Media namespace is not configured.",503);
  return n;
}
function publicId(n,folder,sha){
  if(!["testing","production"].includes(n)||!FOLDERS.includes(folder)||!/^[a-f0-9]{64}$/.test(sha))throw error("Invalid asset identity.");
  return "organigo/"+n+"/"+folder+"/"+sha;
}
function safeUrl(value,cloud,id){
  let u;try{u=new URL(value);}catch{throw error("Cloud response invalid.",503);}
  const prefix="/"+cloud+"/image/upload/";
  if(u.protocol!=="https:"||u.hostname!=="res.cloudinary.com"||u.port||u.username||u.password||u.hash||u.search||!u.pathname.startsWith(prefix))throw error("Cloud response invalid.",503);
  const tail=u.pathname.slice(prefix.length).replace(/^v\d+\//,"");
  if(![".jpg",".jpeg",".png",".webp"].some(ext=>tail===id+ext))throw error("Cloud response identity mismatch.",503);
  return u.href;
}
module.exports={MAX_BYTES,FOLDERS,inspect,metadata,namespace,publicId,safeUrl,error};
