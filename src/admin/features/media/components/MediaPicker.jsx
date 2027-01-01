import {useEffect,useState} from "react";
import {mediaRequest,optimizedMediaUrl} from "../services/mediaApi";
import "../styles/MediaLibrary.css";
export default function MediaPicker({onSelect,onClose,excluded=[]}){
  const [search,setSearch]=useState(""),[page,setPage]=useState(1),[result,setResult]=useState(null),[error,setError]=useState("");
  useEffect(()=>{
    const c=new AbortController();
    const timer=setTimeout(()=>mediaRequest("?"+new URLSearchParams({page:String(page),search,status:"active"}),{signal:c.signal}).then(data=>{if(!c.signal.aborted){setResult(data);setError("");}}).catch(e=>{if(!c.signal.aborted)setError(e.message);}),250);
    return()=>{clearTimeout(timer);c.abort();};
  },[search,page]);
  return <section className="central-media picker">
    <div className="cm-toolbar"><h3>Choose from Media Library</h3><button type="button" onClick={onClose}>Close</button></div>
    <input aria-label="Search media" placeholder="Search filename" value={search} onChange={e=>{setResult(null);setSearch(e.target.value);setPage(1);}}/>
    {error&&<p role="alert">{error}</p>}
    {!result&&!error&&<p>Loading images…</p>}
    {result&&<><div className="cm-grid">{result.assets.map(a=><button type="button" className="cm-asset" key={a._id} disabled={excluded.includes(a.secureUrl)} onClick={()=>onSelect(a.secureUrl)}>
      <img src={optimizedMediaUrl(a.secureUrl,240)} onError={e=>{if(e.currentTarget.src!==a.secureUrl)e.currentTarget.src=a.secureUrl;}} alt={a.alt||a.originalFilename} loading="lazy"/><span>{a.originalFilename}</span><small>{a.folder}</small>
    </button>)}</div>{!result.assets.length&&<p>No matching images.</p>}
    <div className="cm-toolbar"><button type="button" disabled={page<=1} onClick={()=>{setResult(null);setPage(p=>p-1);}}>Previous</button><span>Page {page} of {Math.max(1,result.pages)}</span><button type="button" disabled={page>=result.pages} onClick={()=>{setResult(null);setPage(p=>p+1);}}>Next</button></div></>}
  </section>;
}
