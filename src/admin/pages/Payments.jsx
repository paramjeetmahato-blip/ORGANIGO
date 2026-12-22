import { useState } from "react";
import API from "../../services/api";
import { getToken } from "../../utils/auth";
import { money, paymentState, isCash } from "../utils/store";
import Icon from "../components/Icon";

function exportRows(rows) {
  const data = [["Order","Store","Checkout","Created (UTC)","Method","Amount INR","Status","Receipt","Confirmed (UTC)"],
    ...rows.map(o=>[o.orderId,o.store?.name,o.checkoutGroup,o.createdAt,o.paymentMethod,o.total,paymentState(o),o.paymentReference,o.paidAt])];
  const csv = data.map(row=>row.map(cell=>{
    const text = String(cell ?? "").replaceAll('"','""');
    return '"' + (/^\s*[=+@-]/.test(text) ? "'" : "") + text + '"';
  }).join(",")).join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([csv], {type:"text/csv;charset=utf-8"}));
  link.download = "organigo-transactions.csv";
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}

export default function Payments({
    owner,orders,loading,error,refresh,gateway,
    canManageAccounts = false
  }) {
  const [query,setQuery] = useState("");
  const [status,setStatus] = useState("All");
  const [method,setMethod] = useState("All");
  const [busy,setBusy] = useState("");
  const [message,setMessage] = useState("");
  const rows = orders.filter(o=>
    (status==="All" || status===paymentState(o)) &&
    (method==="All" || isCash(o)===(method==="COD")) &&
    [o.orderId,o.store?.name,o.paymentReference,o.customer?.name].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  async function record(o, refund=false) {
    if (!owner && !canManageAccounts) return;
    if(refund && !o.refundId && !window.confirm("Refund the entire "+money(o.total)+" sandbox payment for "+o.orderId+"?")) return;
    const cash = isCash(o);
    if (cash && !window.confirm("Confirm you received "+money(o.total)+" in cash for "+o.orderId+"? This records the receipt and cannot be undone here.")) return;
    setBusy(o.orderId);
    setMessage("");
    try {
      const response = await fetch(API+"/api/orders/"+encodeURIComponent(o.orderId)+(refund?"/refund":cash?"/collect":"/payment/check"), {
        method:"POST",headers:{Authorization:"Bearer "+getToken()}
      });
      const data = await response.json();
      setMessage(data.message || "Unable to confirm payment.");
    } catch { setMessage("Could not verify the result. Refresh before retrying."); }
    finally { await refresh(); setBusy(""); }
  }
  return <div className="st-stack">
    <div className="st-head"><div><h1>Payments</h1><p>Cash on delivery · {gateway?"Cashfree test mode · No real money":"Online payments disabled"}</p></div>
      <button className="st-btn" aria-label="Refresh" onClick={refresh} disabled={loading}><Icon name="refresh"/>Refresh</button></div>
    <div className="st-stats">{[["Collected","Cash collected"],["Due","Delivered · cash due"],["Pending","Awaiting payment"],["Paid","Online · test only"]].map(([state,label])=>{
      const group=orders.filter(o=>paymentState(o)===state);
      return <button key={state} aria-pressed={status===state} onClick={()=>{setMethod("All");setQuery("");setStatus(status===state?"All":state)}}>
        <span>{label}</span><strong>{loading || error?"—":money(group.reduce((n,o)=>n+o.total,0))}</strong>
        <small>{group.length} {group.length===1?"order":"orders"}</small></button>;
    })}</div>
    {!loading && !error && rows.some(o=>paymentState(o)==="Due") && (
      <p role="note">Delivered COD orders marked Due have no confirmed payment. Check with the rider before recording cash. Do not collect twice.</p>
    )}
    <section className="st-panel">
      <div className="st-head"><h2>Transactions</h2><button className="st-btn" disabled={!rows.length || loading || !!error} onClick={()=>exportRows(rows)}><Icon name="download"/>Export CSV</button></div>
      <div className="st-tools">
        <input type="search" aria-label="Search payments" placeholder="Store, order ID, name or receipt" value={query} onChange={e=>setQuery(e.target.value)}/>
        <select aria-label="Payment method" value={method} onChange={e=>setMethod(e.target.value)}><option value="All">All methods</option><option>COD</option><option>Online</option></select>
        <select aria-label="Payment status" value={status} onChange={e=>setStatus(e.target.value)}>{["All","Pending","Due","Collected","Paid","Cancelled","Expired","Refunded"].map(s=><option key={s} value={s}>{s==="All"?"All statuses":s}</option>)}</select>
      </div>
      {message && <p role="status">{message}</p>}
      {error || loading || !rows.length ? <div className="st-empty">{error || (loading?"Loading transactions…":orders.length?"No matching payments":"No transactions yet")}</div>:
      <div className="st-scroll"><table><thead><tr>{["Order","Method","Amount","Status","Receipt / action"].map(x=><th key={x}>{x}</th>)}</tr></thead>
      <tbody>{rows.map(o=><tr key={o.orderId}><td><strong>{o.orderId}</strong><small>{o.store?.name}</small><small>{o.customer?.name} · {new Date(o.createdAt).toLocaleDateString("en-IN")}</small></td>
        <td>{isCash(o)?"COD":o.paymentMethod}</td><td>{money(o.total)}</td><td><span className="st-tag" data-state={paymentState(o)}>{paymentState(o)}</span></td>
        <td>{paymentState(o)==="Due" || o.status==="Awaiting Payment" ?
          <button className="st-btn" disabled={!!busy || (!owner && !canManageAccounts)} onClick={()=>record(o)}>{busy===o.orderId?"Checking…":isCash(o)?"Record cash":"Check status"}</button>:
          <>
          {o.refundStatus && <small>Refund · {o.refundStatus}</small>}
          {gateway && owner && o.paymentMethod==="Cashfree Sandbox" && o.paymentStatus==="Paid" && o.status==="Delivered" &&
            <button className="st-btn" disabled={!!busy || (!owner && !canManageAccounts)} onClick={()=>record(o,true)}>{o.refundId?"Check refund":"Refund test payment"}</button>}
          {o.paymentReference || "—"}{o.paidAt && <small>{new Date(o.paidAt).toLocaleString("en-IN")}</small>}</>}</td></tr>)}</tbody></table></div>}
    </section>
  </div>;
}
