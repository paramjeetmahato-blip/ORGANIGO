import API_BASE_URL from "../../../../services/api";
import { getToken } from "../../../../utils/auth";
const root=API_BASE_URL+"/api/media";
export async function mediaRequest(endpoint="",{method="GET",body,signal}={}){
  const response=await fetch(root+endpoint,{method,signal,cache:"no-store",headers:{
    Authorization:"Bearer "+getToken(),...(body!==undefined?{"Content-Type":"application/json"}:{})
  },...(body!==undefined?{body:JSON.stringify(body)}:{})});
  const data=await response.json();
  if(!response.ok||!data.success)throw new Error(data.message||"Media request failed.");
  return data;
}
export function uploadMedia(file,folder,alt,onProgress){
  return new Promise((resolve,reject)=>{
    const xhr=new XMLHttpRequest();
    const query=new URLSearchParams({folder,filename:file.name,alt});
    xhr.open("POST",root+"/upload?"+query);
    xhr.setRequestHeader("Authorization","Bearer "+getToken());
    xhr.setRequestHeader("Content-Type","application/octet-stream");
    xhr.timeout=90000;
    xhr.upload.onprogress=e=>{if(e.lengthComputable)onProgress(Math.round(e.loaded/e.total*100));};
    xhr.onload=()=>{
      let data;try{data=JSON.parse(xhr.responseText);}catch{reject(new Error("Invalid upload response."));return;}
      if(xhr.status>=200&&xhr.status<300&&data.success)resolve(data);
      else reject(new Error(data.message||"Upload failed."));
    };
    xhr.onerror=xhr.ontimeout=()=>reject(new Error("Upload outcome uncertain. Retry the same file safely."));
    xhr.send(file);
  });
}
export function optimizedMediaUrl(value,width){
  try{
    const u=new URL(value),m=u.pathname.match(/^\/([a-zA-Z0-9_-]+)\/image\/upload\/(v\d+\/)?(organigo\/(?:testing|production)\/[a-z0-9/-]+\/[a-f0-9]{64}\.(?:png|jpe?g|webp))$/);
    if(u.protocol==="https:"&&u.hostname==="res.cloudinary.com"&&!u.search&&!u.hash&&m&&[240,480,960,1440].includes(width)){
      return u.origin+"/"+m[1]+"/image/upload/f_auto,q_auto,c_limit,w_"+width+"/"+(m[2]||"")+m[3];
    }
  }catch{/* preserve existing URL */}
  return value;
}
