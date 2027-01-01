import {testingMediaUrl} from "../src/utils/frontendTestingMedia.mjs";
export function rewriteTestingCss(css,enabled){
 if(!enabled)return css;
 return css.replace(/url\(\s*(["']?)(\/(?:categories|prep|services)\/[a-zA-Z0-9_.-]+)\1\s*\)/g,(whole,quote,source)=>{
  const url=testingMediaUrl(source,undefined,true);
  return url===source?whole:'url("'+url+'")';
 });
}
export default function testingMediaCss(){
 let building=false;
 return {
  name:"organigo-testing-media-css",
  configResolved(config){building=config.command==="build";},
  enforce:"pre",
  transform(code,id){
   const normalized=id.split("?")[0].replaceAll("\\","/");
   if(building&&normalized.endsWith("/src/utils/frontendTestingMedia.mjs")){
    return {code:`export const TESTING_MEDIA_MAP=Object.freeze({});export const testingMediaEnabled=()=>false;export const testingMediaUrl=source=>source;export const testingMediaOriginal=source=>source;export const testingMediaCandidates=source=>[source];`,map:null};
   }
   if(building||process.env.VITE_TESTING_MEDIA!=="1"||!id.split("?")[0].endsWith(".css")||!id.replaceAll("\\","/").includes("/src/styles/"))return null;
   const mapped=rewriteTestingCss(code,true);
   return mapped===code?null:{code:mapped,map:null};
  }
 };
}
