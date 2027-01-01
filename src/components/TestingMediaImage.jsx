import {useState} from "react";
import {testingMediaUrl} from "../utils/frontendTestingMedia.mjs";
// Apply only to the exact approved local source and never override an existing
// srcSet or non-local image. Preserve the caller's fallback after local failure.
export default function TestingMediaImage({src,srcSet,onError,width,...props}){
 const [failed,setFailed]=useState(null);
 const remote=srcSet?src:testingMediaUrl(src,width);
 const mapped=remote!==src&&failed!==src;
 return <img {...props} width={width} src={mapped?remote:src} srcSet={srcSet} onError={e=>{
   if(mapped){setFailed(src);return;}
   onError?.(e);
 }}/>;
}
