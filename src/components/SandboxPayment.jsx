import { useState } from "react";
import API from "../services/api";
import { getToken } from "../utils/auth";

let loading;
function checkoutSdk() {
  if (window.Cashfree) return Promise.resolve(window.Cashfree);
  if (!loading) loading = new Promise((resolve,reject)=>{
    const script=document.createElement("script");
    script.src="https://sdk.cashfree.com/js/v3/cashfree.js";
    script.onload=()=>resolve(window.Cashfree);
    script.onerror=()=>{ loading=null; reject(new Error("Could not load checkout. Please retry.")); };
    document.head.appendChild(script);
  });
  return loading;
}

export default function SandboxPayment({order,refresh}) {
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const waiting=order.status==="Awaiting Payment";
  const api=async operation=>{
    const response=await fetch(API+"/api/orders/"+encodeURIComponent(order.orderId)+"/payment/"+operation,{
      method:"POST",headers:{Authorization:"Bearer "+getToken()}
    });
    const result=await response.json();
    if (!response.ok) throw new Error(result.message);
    return result;
  };
  async function pay(start) {
    if (busy) return;
    setBusy(true);
    setNotice("");
    try {
      let result = await api(start?"start":"check");
      if (start && result.sessionId) {
        const Cashfree=await checkoutSdk();
        await Cashfree({mode:"sandbox"}).checkout({paymentSessionId:result.sessionId,redirectTarget:"_modal"});
        result=await api("check");
      }
      setNotice(result.message);
      await refresh();
    } catch(e) {setNotice(e.message || "Unable to verify. Check status before retrying.");}
    finally { setBusy(false); }
  }
  return <section style={{background:"#eef8ef",padding:14,borderRadius:12,marginBlock:10}}>
    <strong>Cashfree test · {order.paymentStatus}</strong>
    {waiting && <><p>No real money. Pay before {new Date(order.paymentExpiresAt).toLocaleTimeString("en-IN")} or the order will expire.</p>
      <button style={{background:"#08763c",color:"white",borderRadius:10,padding:"10px 16px",marginRight:10}} disabled={busy} onClick={()=>pay(true)}>Pay ₹{order.total} · Test</button>
      <button style={{background:"white",color:"#075833",borderRadius:10,padding:"10px"}} disabled={busy} onClick={()=>pay(false)}>Check status</button>
      <p role="status">{busy?"Checking payment…":notice}</p></>}
  </section>;
}
