import {useState} from "react";
import {testingMediaUrl} from "../utils/frontendTestingMedia.mjs";
import {mediaDisplayLabel,mediaFallbackSvg} from "../utils/mediaLabels.mjs";
export default function TestingMediaImage({src,srcSet,onError,width,alt,...props}){
 const [failed,setFailed]=useState(null);
 const [terminal,setTerminal]=useState(null);
 const remote=srcSet?src:testingMediaUrl(src,width);
 const mapped=remote!==src&&failed!==src;
 const fallback=terminal===src;
 return <img {...props} alt={alt ?? mediaDisplayLabel(src)} width={width}
   src={fallback?mediaFallbackSvg(src,alt):mapped?remote:src}
   srcSet={fallback?undefined:srcSet} onError={e=>{
     if(fallback)return;
     if(mapped){setFailed(src);return;}
     // Existing callers own their retry chain. Do not skip alternate images.
     if(onError){onError(e);return;}
     setTerminal(src);
   }}/>;
}
