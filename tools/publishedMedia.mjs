import {PUBLISHED_MEDIA} from "../src/utils/publishedMedia.mjs";
export function rewritePublishedCss(code) {
 return code.replace(/url\(\s*(["']?)(\/(?:categories|prep|services)\/[a-zA-Z0-9_.-]+)\1\s*\)/g,(whole,quote,source)=>Object.hasOwn(PUBLISHED_MEDIA,source)?'url("'+PUBLISHED_MEDIA[source]+'")':whole);
}
export default function publishedMedia(){
 const serve=server=>{server.middlewares.use((req,res,next)=>{
  const source=(req.url||"").split("?")[0];
  if(!["GET","HEAD"].includes(req.method)||!Object.hasOwn(PUBLISHED_MEDIA,source))return next();
  res.statusCode=302;res.setHeader("Location",PUBLISHED_MEDIA[source]);res.setHeader("Cache-Control","no-store");res.end();
 });};
 return {name:"organigo-published-media",enforce:"pre",configureServer:serve,configurePreviewServer:serve,transform(code,id){
   if(!id.split("?")[0].endsWith(".css"))return null;
   const mapped=rewritePublishedCss(code);
   return mapped===code?null:{code:mapped,map:null};
 }};
}
