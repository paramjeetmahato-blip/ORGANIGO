import {useCallback,useEffect,useRef,useState} from "react";
import API from "../services/api";
import {getToken} from "../utils/auth";
import "../styles/common/SupportConversation.css";

async function request(path,body){
  const response=await fetch(API+"/api/support/"+path,{
    method:body?"POST":"GET",cache:"no-store",signal:AbortSignal.timeout(12000),
    headers:{Authorization:"Bearer "+getToken(),"Content-Type":"application/json"},
    body:body?JSON.stringify(body):undefined
  });
  if(!response.ok) throw new Error(response.status===429?"Too many requests. Please wait a minute.":"Unable to connect. Try again.");
  return response.json();
}

function useFeed(path){
  const [data,setData]=useState(null);
  const [error,setError]=useState("");
  const seq=useRef(0);
  const invalidate=useCallback(()=>{seq.current++;},[]);
  const refresh=useCallback(async()=>{
    const key=++seq.current;
    try{
      const next=await request(path);
      if(key===seq.current){setData(next);setError("");}
    }catch{
      if(key===seq.current)setError("Could not refresh. Retrying automatically.");
    }
  },[path]);
  useEffect(()=>{
    const update=()=>{if(!document.hidden)refresh();};
    const first=setTimeout(update,0);
    const timer=setInterval(update,path.startsWith("inbox")?22000:15000);
    document.addEventListener("visibilitychange",update);
    return ()=>{invalidate();clearTimeout(first);clearInterval(timer);document.removeEventListener("visibilitychange",update);};
  },[refresh,path,invalidate]);
  return {data,error,refresh,accept:next=>{seq.current++;setData(next);setError("");}};
}

export function Conversation({id="mine",onReply}){
  const {data,error,accept}=useFeed(id);
  const [busy,setBusy]=useState(false);
  const [failure,setFailure]=useState("");
  const log=useRef(null);
  const last=data?.messages.at(-1)?._id;
  useEffect(()=>{if(log.current)log.current.scrollTop=log.current.scrollHeight;},[last]);
  const customer=id==="mine";
  async function send(event){
    event.preventDefault();
    const form=event.currentTarget;
    const text=form.elements.message.value.trim();
    if(!text||busy)return;
    setBusy(true);setFailure("");
    try{
      accept(await request(id,{text}));
      form.reset();
      onReply?.();
    }catch{setFailure("Message delivery unconfirmed. Check the conversation before retrying.");}
    finally{setBusy(false);}
  }
  return <section className="care-thread" aria-label="Support conversation">
    <strong>{customer?"Customer care":"Conversation #"+id.slice(-6)}</strong>
    <p role="status">{error || (!data?"Connecting…":data.waiting?(customer?"Waiting for a reply":"Reply requested"):customer?"Leave a message. Replies appear here.":"Replied")}</p>
    <div ref={log} role="log" aria-live="polite">
      {data?.messages.map(m=>{
        const own=m.sender===(customer?"customer":"superadmin");
        return <div key={m._id} className={own?"care-own":""}>
          <small>{own?"You":customer?"Support":"Customer"} · {new Date(m.at).toLocaleString("en-IN",{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"})}</small>
          <div>{m.text}</div></div>;
      })}
    </div>
    <form onSubmit={send}>
      <input name="message" aria-label="Message" maxLength={600} required disabled={busy} placeholder="Write a message" autoComplete="off"/>
      <button disabled={busy}>{busy?"Sending…":"Send"}</button>
    </form>
    {failure && <p role="alert">{failure}</p>}
    <small>Never share OTPs, PINs or card details. Only the last 100 messages are kept.</small>
  </section>;
}

export function SupportInbox(){
  const [page,setPage]=useState(0);
  const [selected,select]=useState("");
  const {data,error,refresh}=useFeed("inbox?page="+page);
  return <section className="care-inbox"><aside><h2>Customer support</h2>
    {error && <p role="alert">{error}</p>}
    {data?.rows.length===0 && <p>No requests here.</p>}
    {data?.rows.map(row=><button key={row._id} aria-pressed={row._id===selected} onClick={()=>select(row._id)}>
      #{row._id.slice(-6)} · {row.waiting?"Needs reply":"Replied"}<br/><small>{new Date(row.updatedAt).toLocaleString("en-IN")}</small>
    </button>)}
    {page>0 && <button onClick={()=>setPage(page-1)}>Previous</button>}
    {data?.more && <button onClick={()=>setPage(page+1)}>Next</button>}
  </aside>{selected?<Conversation key={selected} id={selected} onReply={refresh}/>:<p>Choose a conversation to reply.</p>}</section>;
}
