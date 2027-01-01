export function selectedFiles(files,root){
  const map=new Map();
  for(const file of files){
    const part=file.webkitRelativePath||file.name;
    const path=root==="public"?part:"src/assets/"+file.name;
    if(root==="public"&&!part.startsWith("public/"))throw new Error("Select the project's public folder, not its parent.");
    if(map.has(path))throw new Error("Duplicate selected path: "+path);
    map.set(path,file);
  }
  return map;
}
export async function verifyFile(file,row,cryptoImpl=globalThis.crypto){
  if(!file||file.size!==row.bytes)throw new Error("Missing or changed file: "+row.path);
  const bytes=await file.arrayBuffer();
  const hash=Array.from(new Uint8Array(await cryptoImpl.subtle.digest("SHA-256",bytes)),b=>b.toString(16).padStart(2,"0")).join("");
  if(hash!==row.sha256)throw new Error("Content changed: "+row.path);
  return file;
}
export function verifiedAsset(row,asset){
  if(!asset||asset.namespace!=="testing"||asset.state!=="READY"||asset.archived!==false||asset.sha256!==row.sha256||asset.bytes!==row.bytes||asset.folder!==row.folder||asset.publicId!=="organigo/testing/"+row.folder+"/"+row.sha256||!/^[a-f0-9]{24}$/i.test(asset._id)||!/^[a-zA-Z0-9_-]{1,100}$/.test(asset.cloudName)||!["jpg","png","webp"].includes(asset.format))throw new Error("Asset conflict: "+row.path);
  const url=new URL(asset.secureUrl);
  const path="/"+asset.cloudName+"/image/upload/";
  const suffix=asset.publicId+"."+asset.format;
  const rest=url.pathname.slice(path.length).replace(/^v\d+\//,"");
  if(url.origin!=="https://res.cloudinary.com"||url.username||url.password||url.search||url.hash||!url.pathname.startsWith(path)||rest!==suffix)throw new Error("Unsafe asset URL: "+row.path);
  return {...row,assetId:asset._id,publicId:asset.publicId,secureUrl:asset.secureUrl};
}
export async function readRegistry(request){
  const assets=new Map();let expected=null;
  for(let page=1;page<=100;page++){
    const data=await request("?status=all&page="+page);
    if(data.namespace!=="testing"||data.page!==page||!Number.isInteger(data.pages)||data.pages<0||data.pages>100||!Number.isInteger(data.total)||data.total<0||!Array.isArray(data.assets))throw new Error("Testing registry unavailable or too large.");
    if(expected===null)expected=data.total;
    if(data.total!==expected)throw new Error("Registry changed. Refresh and retry.");
    for(const asset of data.assets){
      if(assets.has(asset.sha256)||asset.namespace!=="testing")throw new Error("Registry changed or inconsistent.");
      assets.set(asset.sha256,asset);
    }
    if(page>=data.pages){
      if(assets.size!==expected)throw new Error("Incomplete registry. Refresh and retry.");
      return assets;
    }
  }
  throw new Error("Registry limit reached.");
}
