import TestingMediaImage from "../TestingMediaImage";
import {mediaFallbackSvg,mediaDisplayLabel} from "../../utils/mediaLabels.mjs";
import {useEffect,useRef,useState} from "react";

export function mediaUrl(value,type){
  try{
    const url=new URL(value);
    return url.protocol==="https:" && url.hostname==="res.cloudinary.com" &&
      !url.username && !url.password && !url.port &&
      url.pathname.includes("/"+type+"/upload/") ? url.href : "";
  }catch{return "";}
}

function resized(url,width){
  // Only apply a fixed Cloudinary delivery transformation to approved original images.
  return mediaUrl(url,"image")?url.replace("/image/upload/","/image/upload/f_auto,q_auto,w_"+width+",c_limit/"):url;
}
function sources(url){return [360,640,960,1440].map(w=>resized(url,w)+" "+w+"w").join(", ");}
export function LandingPhoto({section, fallback, secondaryFallback, alt="",priority=false,mobile=false,children}){
  const supplied=mediaUrl(section?.image,"image");
  const small=mobile?mediaUrl(section?.mobileImage,"image"):"";
  const [failed,setFailed]=useState([]);
  const [original,setOriginal]=useState(false);
  const src=[supplied,secondaryFallback,fallback].find(url=>url&&!failed.includes(url));
  if(!src)return children||<img className="lp-picture" src={mediaFallbackSvg(fallback,alt)} alt={mediaDisplayLabel(fallback,alt)}/>;
  return <picture className="lp-picture">
    {small&&!failed.includes(small)&&<source media="(max-width: 600px)" srcSet={original?small:sources(small)} sizes="100vw"/>}
    <TestingMediaImage src={src} srcSet={mediaUrl(src,"image")&&!original?sources(src):undefined}
      sizes={priority?"(max-width: 600px) 100vw, 55vw":"(max-width: 600px) 50vw, 33vw"} alt={supplied===src?section.altText||alt:alt} width={960} height={640}
      loading={priority?"eager":"lazy"} fetchPriority={priority?"high":"auto"} decoding="async"
      onError={event=>{if(!original){setOriginal(true);return;}const failedSrc=event.currentTarget.currentSrc;setFailed(previous=>[...previous,failedSrc===small?small:src]);}}/>
  </picture>;
}

// Real, user-controlled playback. Don't assign a video URL until its card is near the viewport.
export function LandingVideo({section,hero=false}){
  const ref=useRef(null);
  const videoRef=useRef(null);
  const [near,setNear]=useState(false);
  const [saveData]=useState(()=>typeof navigator!=="undefined"&&Boolean(navigator.connection?.saveData));
  const [failed,setFailed]=useState(false);
  const src=mediaUrl(section.video,"video");
  const poster=mediaUrl(section.poster,"image")||mediaUrl(section.image,"image")||(hero?"/services/table-preview.jpg":"");
  useEffect(()=>{
    if(!src||saveData)return;
    const node=ref.current;
    if(!("IntersectionObserver" in window)){setNear(true);return;}
    const load=new IntersectionObserver(([entry])=>{if(entry.isIntersecting){setNear(true);load.disconnect();}},{rootMargin:"180px"});
    const pause=new IntersectionObserver(([entry])=>{if(!entry.isIntersecting)videoRef.current?.pause();},{threshold:.1});
    if(node){load.observe(node);pause.observe(node);}
    const onVisibility=()=>{if(document.hidden)videoRef.current?.pause();};
    document.addEventListener("visibilitychange",onVisibility);
    return ()=>{load.disconnect();pause.disconnect();document.removeEventListener("visibilitychange",onVisibility);};
  },[src,saveData]);
  if(!src)return null;
  return <figure className={"lp-video"+(hero?" lp-hero-video":"")} ref={ref}>
    {failed?(hero?<LandingPhoto section={section} fallback="/services/table-preview.jpg" alt="Fresh produce and everyday food"/>:<div className="lp-video-fallback">Video temporarily unavailable.</div>):
      saveData&&!near?<button className="lp-video-fallback" type="button" onClick={()=>setNear(true)}>Load video (data saver)</button>:<video ref={videoRef} src={near?src:undefined} poster={(hero||near)?resized(poster,960)||undefined:undefined} controls playsInline preload="none"
        onError={()=>setFailed(true)} aria-label={section.heading}/>}
    <figcaption>{section.heading}{section.caption&&<small>{section.caption}</small>}</figcaption>
  </figure>;
}
