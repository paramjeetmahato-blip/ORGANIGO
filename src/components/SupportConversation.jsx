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
    const timer=setInterval(update,path.includes("inbox")?22000:path==="tickets/orders"?120000:15000);
    document.addEventListener("visibilitychange",update);
    return ()=>{invalidate();clearTimeout(first);clearInterval(timer);document.removeEventListener("visibilitychange",update);};
  },[refresh,path,invalidate]);
  return {data,error,refresh,accept:next=>{seq.current++;setData(next);setError("");}};
}

export function Conversation({id="mine",onReply,customer=id==="mine",owner=false}){
  const {data,error,accept}=useFeed(id);
  const [busy,setBusy]=useState(false);
  const [failure,setFailure]=useState("");
  const log=useRef(null);
  const last=data?.messages.at(-1)?._id;
  useEffect(()=>{if(log.current)log.current.scrollTop=log.current.scrollHeight;},[last]);
  const ticket=id.startsWith("tickets/");
  const canReply=customer||!ticket||data?.mine;
  async function act(action){
    if(busy)return;
    setBusy(true);setFailure("");
    try{accept(await request(id,{action}));onReply?.();}
    catch{setFailure("Ticket changed or unavailable. Refresh and try again.");}
    finally{setBusy(false);}
  }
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
    <strong>{customer?"Customer care":"Conversation #"+(data?.reference||id.slice(-6))}</strong>
    {ticket&&data?.state&&<div className="care-actions">
      <b>{data.state}</b>
      {!customer&&data.state!=="resolved"&&(data.mine?
        <><button disabled={busy} onClick={()=>act("resolve")}>Resolve</button>
          {!owner&&<button disabled={busy} onClick={()=>act("escalate")}>Escalate</button>}
          <button disabled={busy} onClick={()=>act("release")}>Return to queue</button></>:
        (owner||data.state==="open")&&<button disabled={busy} onClick={()=>act("claim")}>{data.state==="assigned"?"Take over":"Assign to me"}</button>)}
    </div>}
    <p role="status">{error || (!data?"Connecting…":data.waiting?(customer?"Waiting for a reply":"Reply requested"):customer?"Leave a message. Replies appear here.":"Replied")}</p>
    <div ref={log} role="log" aria-live="polite">
      {data?.messages.map(m=>{
        const own=customer?m.sender==="customer":m.sender!=="customer";
        return <div key={m._id} className={own?"care-own":""}>
          <small>{own?(customer?"You":"Support team"):customer?"Support":"Customer"} · {new Date(m.at).toLocaleString("en-IN",{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"})}</small>
          <div>{m.text}</div></div>;
      })}
    </div>
    {canReply&&<form onSubmit={send}>
      <input name="message" aria-label="Message" maxLength={600} required disabled={busy} placeholder="Write a message" autoComplete="off"/>
      <button disabled={busy}>{busy?"Sending…":"Send"}</button>
    </form>}
    {failure && <p role="alert">{failure}</p>}
    <small>Never share OTPs, PINs or card details. Only the last 100 messages are kept.</small>
  </section>;
}

export function CustomerCare(){
  const {data,error}=useFeed("tickets/orders");
  const [order,choose]=useState("");
  return <div className="care-panel">
    <label>What do you need help with?
      <select value={order} onChange={e=>choose(e.target.value)}>
        <option value="">Account or general help</option>
        {data?.orders.map(o=><option key={o._id} value={o._id}>{o.orderId} · {o.store?.name} · {new Date(o.createdAt).toLocaleDateString("en-IN")}</option>)}
      </select>
    </label>
    {error&&<p role="alert">{error}</p>}
    <small>{order?"Your order’s store support team can read this chat.":"Select an order above for help from the store."}</small>
    <Conversation key={order} id={order?"tickets/"+order:"mine"} customer/>
  </div>;
}
export function SupportInbox({owner=false,branch=""}){
  const [queue,change]=useState("");
  return <div className="care-panel">
    <div className="care-actions">
      <h2>Customer support</h2>
      <select aria-label="Support queue" value={queue} onChange={e=>change(e.target.value)}>
        <option value="">All order tickets</option>
        <option value="open">New requests</option>
        <option value="mine">Assigned to me</option>
        <option value="assigned">In progress</option>
        <option value="escalated">Escalated</option>
        <option value="resolved">Resolved</option>
        {owner&&<option value="general">General & account help</option>}
      </select>
    </div>
    <Queue key={queue+branch} queue={queue} owner={owner} branch={branch}/>
  </div>;
}
function Queue({queue,owner,branch}){
  const [page,setPage]=useState(0);
  const [selected,select]=useState("");
  const {data,error,refresh}=useFeed((queue==="general"?"inbox?page=":"tickets/inbox?branch="+encodeURIComponent(branch)+"&state="+queue+"&page=")+page);
  return <section className="care-inbox"><aside>{!data&&!error&&<p>Loading requests…</p>}
    {error && <p role="alert">{error}</p>}
    {data?.rows.length===0 && <p>No requests here.</p>}
    {data?.rows.map(row=><button key={row._id} aria-pressed={row._id===selected} onClick={()=>select(row._id)}>
      {row.reference||"#"+row._id.slice(-6)} {row.state}<br/>{row.store}  · {row.waiting?"Needs reply":"Replied"}<br/><small>{new Date(row.updatedAt).toLocaleString("en-IN")}</small>
    </button>)}
    {page>0 && <button onClick={()=>setPage(page-1)}>Previous</button>}
    {data?.more && <button onClick={()=>setPage(page+1)}>Next</button>}
  </aside>{selected?<Conversation key={selected} id={queue==="general"?selected:"tickets/"+selected} owner={owner} onReply={refresh}/>:<p>Select a request to see its history and reply.</p>}</section>;
}
