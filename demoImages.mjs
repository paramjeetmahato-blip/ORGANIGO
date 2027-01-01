import { createHash } from "node:crypto";

const fixtures=/\/src\/admin\/pages\/(chaibasaDemo|produceDemo|marketPacks)\.json$/;
// Preserve original fixtures for local development and backend fixture tests.
// A normal production build contains neither Base64 samples nor emitted JPGs.
export function demoImages() {
  const emitted=new Set();
  let testingBuild=false;
  return {
    name:"demo-catalog-images",
    apply:"build",
    enforce:"pre",
    configResolved(config){testingBuild=config.mode==="catalog-testing";},
    buildStart(){emitted.clear();},
    transform(source,id){
      if(!fixtures.test(id.split("?")[0].replaceAll("\\","/")))return;
      if(!testingBuild)return {code:"[]",map:null};
      const rows=JSON.parse(source);
      for(const row of rows){
        const prefix="data:image/jpeg;base64,";
        if(typeof row.image!=="string"||!row.image.startsWith(prefix))throw Error("Unexpected demo image for "+row.sku);
        const bytes=Buffer.from(row.image.slice(prefix.length),"base64");
        const hash=createHash("sha256").update(bytes).digest("hex").slice(0,20);
        const fileName="assets/demo-"+hash+".jpg";
        if(!emitted.has(fileName)){this.emitFile({type:"asset",fileName,source:bytes});emitted.add(fileName);}
        row.image="/"+fileName;
      }
      return {code:JSON.stringify(rows),map:null};
    }
  };
}
