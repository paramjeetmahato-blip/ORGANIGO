import {useEffect,useState} from "react";
import {openWhatsAppMessage} from "../utils/whatsapp.mjs";
import API from "../services/api";
import "../styles/customer/AddressRequest.css";

const endpoint=API+"/api/addresses/requests";
const pending="organigoPendingAddressRequest";

export default function AddressRequest({request,onUse}){
  const [id,setId]=useState(()=>sessionStorage.getItem(pending));
  const [link,setLink]=useState("");
  const [answer,setAnswer]=useState(null);
  const [notice,setNotice]=useState("");
  const [busy,setBusy]=useState(false);
  useEffect(()=>{
    if(!id||answer)return;
    let stopped=false,timer;
    async function check(){
      try{
        const data=await request(endpoint+"/"+id,{cache:"no-store",signal:AbortSignal.timeout(9000)});
        if(stopped)return;
        if(data.answer){setAnswer(data.answer);setNotice("");return}
      }catch(error){
        if(stopped)return;
        if(error.status===410){
          sessionStorage.removeItem(pending);
          setId(null);setLink("");setNotice(error.message);return;
        }
        setNotice("Could not check the request. Retrying…");
      }
      if(!stopped)timer=setTimeout(check,12000);
    }
    timer=setTimeout(check,100);
    return ()=>{stopped=true;clearTimeout(timer)};
  },[id,answer,request]);
  async function create(){
    setBusy(true);setNotice("");
    try{
      const data=await request(endpoint,{method:"POST"});
      sessionStorage.setItem(pending,data.id);
      setId(data.id);
      setLink(window.location.origin+"/share-address#"+data.token);
    }catch(error){setNotice(error.message)}
    finally{setBusy(false)}
  }
  async function finish(use){
    setBusy(true);
    try{
      await request(endpoint+"/"+id,{method:"DELETE"});
      sessionStorage.removeItem(pending);
      if(use)onUse(answer);
      setId(null);setAnswer(null);setNotice("");setLink("");
    }catch(error){setNotice(error.message)}
    finally{setBusy(false)}
  }
  async function copy(){
    try{await navigator.clipboard.writeText(link);setNotice("Link copied.")}
    catch{setNotice("Copy the link below.");}
  }
  return <section className="address-request" data-pending={Boolean(id)}>
    {!id?<button type="button" disabled={busy} onClick={create}>
      <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
        <path d="M4 17a10 10 0 1 1 4 4l-6 1Z"/><path d="M8 7h2l1 3-1 1q1 2 3 3l1-1 3 1v2q-1 3-6-1T8 7Z" fill="currentColor" strokeWidth=".7"/>
      </svg>{busy?"Creating link…":"Request someone’s address"}<span aria-hidden="true">›</span>
    </button>:
      answer?<><strong>Address received</strong>
        <p>{[answer.houseNo,answer.floor,answer.area,answer.landmark,answer.city,answer.state,answer.pincode].filter(Boolean).join(", ")}</p>
        <button type="button" disabled={busy} onClick={()=>finish(true)}>Use in form</button>
        <button type="button" disabled={busy} onClick={()=>finish(false)}>Discard</button></>:
      <><strong>Waiting for an address</strong>
        <p>Send the private link to one person. It expires in 30 minutes. Return here to review their address.</p>
        {link&&<><button type="button" onClick={()=>openWhatsAppMessage("Please confirm your delivery address for ORGANIGO. Only open if you know me. "+link)}>WhatsApp</button>
          <button type="button" onClick={copy}>Copy link</button>
          {notice==="Copy the link below."&&<input readOnly aria-label="Address request link" value={link} onFocus={e=>e.target.select()}/>}</>}
        <button type="button" disabled={busy} onClick={()=>finish(false)}>Cancel request</button></>}
    <span role="status">{notice}</span>
  </section>;
}
