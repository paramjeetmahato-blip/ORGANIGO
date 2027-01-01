import {useEffect,useRef,useState} from "react";
import {mediaRequest,uploadMedia,optimizedMediaUrl} from "../services/mediaApi";
import "../styles/MediaLibrary.css";
import MediaBulkImport from "../components/MediaBulkImport";
const size=n=>n>=1048576?(n/1048576).toFixed(2)+" MB":(n/1024).toFixed(1)+" KB";
function LocalPreview({file}){
  const [src,setSrc]=useState("");
  useEffect(()=>{const url=URL.createObjectURL(file);setSrc(url);return()=>URL.revokeObjectURL(url);},[file]);
  return src?<img className="cm-local-preview" src={src} alt="Selected image preview"/>:null;
}
export default function MediaLibrary(){
  const [result,setResult]=useState(null),[error,setError]=useState(""),[notice,setNotice]=useState("");
  const [search,setSearch]=useState(""),[folder,setFolder]=useState(""),[status,setStatus]=useState("active"),[page,setPage]=useState(1),[revision,setRevision]=useState(0);
  const [uploadFolder,setUploadFolder]=useState("products/harvest"),[alt,setAlt]=useState(""),[queue,setQueue]=useState([]),[busy,setBusy]=useState(false),[progress,setProgress]=useState({}),[detail,setDetail]=useState(null);
  const input=useRef(null),guard=useRef(false),operation=useRef(0);
  useEffect(()=>{
    const controller=new AbortController();
    const timer=setTimeout(()=>mediaRequest("?"+new URLSearchParams({search,folder,status,page:String(page)}),{signal:controller.signal}).then(data=>{if(!controller.signal.aborted){setResult(data);setError("");}}).catch(e=>{if(!controller.signal.aborted)setError(e.message);}),250);
    return()=>{clearTimeout(timer);controller.abort();};
  },[search,folder,status,page,revision]);
  function refresh(){setRevision(v=>v+1);}
  function addFiles(files){
    if(guard.current)return;
    const next=Array.from(files);
    if(next.length>20||next.some(f=>!["image/jpeg","image/png","image/webp"].includes(f.type)||f.size>5242880||!f.size)){
      setError("Select up to 20 JPEG, PNG or WebP images, each up to 5 MB.");return;
    }
    setQueue(next);setProgress({});setError("");
  }
  async function post(){
    if(guard.current||!queue.length)return;
    guard.current=true;setBusy(true);setNotice("");setError("");
    let done=0,duplicates=0;
    try{
      for(let i=0;i<queue.length;i++){
        const file=queue[i];
        const data=await uploadMedia(file,uploadFolder,alt,p=>setProgress(old=>({...old,[i]:p===100?"Verifying…":p+"%"})));
        setProgress(old=>({...old,[i]:data.duplicate?(data.asset.archived?"Already archived — restore to reuse":"Already in library"):"Saved"}));
        done++;if(data.duplicate)duplicates++;
      }
      setNotice(done+" processed, "+duplicates+" reused.");setQueue([]);
    }catch(e){setError(done+" processed before stopping: "+e.message);}
    finally{guard.current=false;setBusy(false);refresh();}
  }
  async function archive(asset){
    if(guard.current)return;
    guard.current=true;setBusy(true);setError("");
    try{await mediaRequest("/"+asset._id+"/archive",{method:"PATCH",body:{archived:!asset.archived}});setDetail(null);refresh();}
    catch(e){setError(e.message);}finally{guard.current=false;setBusy(false);}
  }
  async function inspect(asset){
    const id=++operation.current;setDetail({asset,loading:true});
    try{
      const [usage,history]=await Promise.all([mediaRequest("/"+asset._id+"/usage"),mediaRequest("/"+asset._id+"/history")]);
      if(operation.current===id)setDetail({asset,usage,history:history.history});
    }catch(e){if(operation.current===id)setDetail({asset,error:e.message});}
  }
  return <div className="central-media">
    <header className="cm-toolbar"><div><h2>Central Media Library</h2><p>Public business images · {result?.namespace||"Connecting"}</p></div><button onClick={refresh} disabled={busy}>Refresh</button></header>
    {result&&<div className="cm-stats"><div><small>Registered assets</small><strong>{result.stats.count}</strong></div><div><small>Original file bytes</small><strong>{size(result.stats.bytes)}</strong></div><div><small>Archived</small><strong>{result.stats.archived}</strong></div></div>}
    <p className="cm-muted">Only registered assets are counted. Provider storage and bandwidth totals are not measured here. Do not upload confidential documents.</p>
    {error&&<p role="alert" className="cm-error">{error}</p>}{notice&&<p role="status">{notice}</p>}
    <section className="cm-panel">
      <h3>Upload public images</h3>
      <div className="cm-toolbar"><label>Folder<select value={uploadFolder} disabled={busy} onChange={e=>setUploadFolder(e.target.value)}>{(result?.folders||[uploadFolder]).map(f=><option key={f}>{f}</option>)}</select></label>
      <label>Alt text (optional)<input value={alt} maxLength={250} disabled={busy} onChange={e=>setAlt(e.target.value)}/></label></div>
      <div className="cm-drop" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();addFiles(e.dataTransfer.files);}}>
        <input ref={input} type="file" multiple accept="image/png,image/jpeg,image/webp" hidden onChange={e=>{addFiles(e.target.files);e.target.value="";}}/>
        <button type="button" disabled={busy||!result} onClick={()=>input.current?.click()}>Choose images</button><span>or drag and drop · maximum 5 MB each</span>
      </div>
      {queue.map((file,i)=><div className="cm-queue" key={i}><LocalPreview file={file}/><span>{file.name} · {size(file.size)}</span><span>{progress[i]||"Ready"}</span></div>)}
      <button className="cm-primary" disabled={busy||!queue.length||!result} onClick={post}>{busy?"Processing…":"Upload "+queue.length+" images"}</button>
    </section>
    {import.meta.env.DEV && ["localhost","127.0.0.1","[::1]"].includes(window.location.hostname) && result?.namespace==="testing" && <MediaBulkImport onRefresh={refresh}/>}
    <div className="cm-toolbar">
      <input aria-label="Search media" placeholder="Search filename" value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}}/>
      <select aria-label="Folder filter" value={folder} onChange={e=>{setFolder(e.target.value);setPage(1);}}><option value="">All folders</option>{(result?.folders||[]).map(f=><option key={f}>{f}</option>)}</select>
      <select aria-label="Archive filter" value={status} onChange={e=>{setStatus(e.target.value);setPage(1);}}><option value="active">Active</option><option value="archived">Archived</option><option value="all">All statuses</option></select>
    </div>
    {!result&&!error&&<p>Loading media…</p>}
    {result&&<><div className="cm-grid">{result.assets.map(a=><article className="cm-asset" key={a._id}>
      <button className="cm-image" onClick={()=>inspect(a)}><img src={optimizedMediaUrl(a.secureUrl,480)} onError={e=>{if(e.currentTarget.src!==a.secureUrl)e.currentTarget.src=a.secureUrl;}} alt={a.alt||a.originalFilename} loading="lazy"/></button>
      <strong>{a.originalFilename}</strong><small>{a.folder} · {a.width} × {a.height} · {size(a.bytes)}</small>
      <div className="cm-toolbar"><button onClick={async()=>{try{await navigator.clipboard.writeText(a.secureUrl);setNotice("Image URL copied.");}catch{setError("Clipboard unavailable.");}}}>Copy URL</button><button disabled={busy} onClick={()=>archive(a)}>{a.archived?"Restore":"Archive"}</button></div>
    </article>)}</div>{!result.assets.length&&<p>No matching media.</p>}
    <div className="cm-toolbar"><button disabled={page<=1} onClick={()=>setPage(p=>p-1)}>Previous</button><span>Page {page} of {Math.max(1,result.pages)} · {result.total} results</span><button disabled={page>=result.pages} onClick={()=>setPage(p=>p+1)}>Next</button></div></>}
    {detail&&<section className="cm-panel"><div className="cm-toolbar"><h3>{detail.asset.originalFilename}</h3><button onClick={()=>{operation.current++;setDetail(null);}}>Close</button></div>
      <img className="cm-preview" src={optimizedMediaUrl(detail.asset.secureUrl,960)} onError={e=>{if(e.currentTarget.src!==detail.asset.secureUrl)e.currentTarget.src=detail.asset.secureUrl;}} alt={detail.asset.alt||detail.asset.originalFilename}/>
      <p>{detail.asset.width} × {detail.asset.height} · {detail.asset.format.toUpperCase()} · {size(detail.asset.bytes)}</p>
      <div className="cm-toolbar"><a href={optimizedMediaUrl(detail.asset.secureUrl,480)} target="_blank" rel="noreferrer">Mobile preview</a><a href={optimizedMediaUrl(detail.asset.secureUrl,1440)} target="_blank" rel="noreferrer">Desktop preview</a></div>
      {detail.loading&&<p>Checking usage and audit history…</p>}{detail.error&&<p role="alert">{detail.error}</p>}
      {detail.usage&&<><p>Direct product references: {detail.usage.products} · Image sets: {detail.usage.imageSets}</p><p className="cm-muted">{detail.usage.coverage} Zero does not mean safe to delete.</p><h4>Audit history (latest 100)</h4><ul>{detail.history.map((h,i)=><li key={i}>{h.action} · {new Date(h.at).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})} · {String(h.actor)}</li>)}</ul></>}
    </section>}
  </div>;
}
