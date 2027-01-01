import {useRef,useState,useEffect} from "react";
import plan from "../data/migrationPlan.json";
import {selectedFiles,verifyFile,verifiedAsset,readRegistry} from "../utils/mediaMigration.mjs";
import {mediaRequest,uploadMedia} from "../services/mediaApi";
export default function MediaBulkImport({onRefresh}){
  const [open,setOpen]=useState(false),[publicFiles,setPublic]=useState(new Map()),[hero,setHero]=useState(new Map()),[receipt,setReceipt]=useState(new Map()),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[error,setError]=useState("");
  const guard=useRef(false),pause=useRef(false),mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;pause.current=true;};},[]);
  function select(files,root){
    try{const map=selectedFiles(files,root);(root==="public"?setPublic:setHero)(map);setError("");}catch(e){setError(e.message);}
  }
  async function run(upload){
    if(guard.current)return;guard.current=true;pause.current=false;setBusy(true);setError("");
    try{
      setMessage("Checking testing registry…");
      const registry=await readRegistry(mediaRequest),next=new Map();
      for(const row of plan){
        if(registry.has(row.sha256))next.set(row.path,verifiedAsset(row,registry.get(row.sha256)));
      }
      setReceipt(new Map(next));
      if(upload){
        const batch=plan.filter(row=>!next.has(row.path)).slice(0,20);
        // Validate the entire batch before making its first upload.
        const jobs=[];
        for(const row of batch)jobs.push([row,await verifyFile((row.path.startsWith("public/")?publicFiles:hero).get(row.path),row)]);
        for(const [row,file] of jobs){
          if(pause.current)break;
          setMessage("Uploading "+row.path);
          const data=await uploadMedia(file,row.folder,file.name.replace(/\.[^.]+$/,"").replaceAll("-"," "),p=>{if(mounted.current)setMessage(row.path+" · "+(p===100?"Verifying…":p+"%"));});
          next.set(row.path,verifiedAsset(row,data.asset));if(mounted.current)setReceipt(new Map(next));
        }
      }
      if(mounted.current)setMessage(next.size+" / "+plan.length+" verified. "+(pause.current?"Paused.":"Ready to resume."));
    }catch(e){if(mounted.current){setError(e.message);setMessage("Stopped safely. Check registry before retrying.");}}
    finally{guard.current=false;if(mounted.current){setBusy(false);onRefresh();}}
  }
  function download(){
    const data={version:1,namespace:"testing",complete:receipt.size===plan.length,files:plan.filter(r=>receipt.has(r.path)).map(r=>receipt.get(r.path))};
    const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
    const a=document.createElement("a");a.href=url;a.download="ORGANIGO-CentralMedia-Verified-testing.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  if(!open)return <section className="cm-panel"><button onClick={()=>setOpen(true)}>Import existing website images (testing)</button></section>;
  const selected=plan.filter(row=>(row.path.startsWith("public/")?publicFiles:hero).has(row.path)).length;
  return <section className="cm-panel">
    <div className="cm-toolbar"><h3>Existing website images · testing migration</h3><button disabled={busy} onClick={()=>setOpen(false)}>Close</button></div>
    <p>76 reviewed candidates. Original files and website references remain unchanged. Review the suggested folder mapping before importing. Only manifest-matched files are uploaded.</p>
    <div className="cm-toolbar"><label>Select project public folder<input type="file" webkitdirectory="" multiple disabled={busy} onChange={e=>select(e.target.files,"public")}/></label><label>Select src/assets/hero.png<input type="file" accept="image/png" disabled={busy} onChange={e=>select(e.target.files,"hero")}/></label></div>
    <p>{selected} / {plan.length} selected · {receipt.size} verified in testing registry</p>
    <div className="cm-toolbar"><button disabled={busy} onClick={()=>run(false)}>Check registered images</button><button disabled={busy||selected!==plan.length||receipt.size===plan.length} onClick={()=>run(true)}>Import next 20</button><button disabled={!busy} onClick={()=>{pause.current=true;}}>Pause after current image</button><button disabled={busy||!receipt.size} onClick={download}>Download verified mapping</button></div>
    <p role="status">{message}</p>{error&&<p className="cm-error" role="alert">{error}</p>}
    <details><summary>Review all {plan.length} source paths and folders</summary><div style={{maxHeight:350,overflow:"auto"}}><table><thead><tr><th>Source</th><th>Folder</th><th>Status</th></tr></thead><tbody>{plan.map(row=><tr key={row.path}><td>{row.path}</td><td>{row.folder}</td><td>{receipt.has(row.path)?"Verified":(row.path.startsWith("public/")?publicFiles:hero).has(row.path)?"Selected":"Not selected"}</td></tr>)}</tbody></table></div></details>
    <p className="cm-muted">If a rate limit is reached, wait for the existing limit to reset. Recheck and continue; already registered hashes are skipped. No deletion or production migration is available here.</p>
  </section>;
}
