import {useEffect,useRef,useState} from "react";
import PurchaseReturnForm from "./PurchaseReturnForm";

const empty={rows:[],next:null};
export default function SupplierPayments({books,suppliers,request,money,revision,onPosted}){
 const [supplierId,select]=useState(""),[invoices,setInvoices]=useState(empty),[history,setHistory]=useState(empty);
 const [returns,setReturns]=useState(empty),[returnInvoice,setReturnInvoice]=useState(null);
 const [amounts,setAmounts]=useState({}),[fund,setFund]=useState("1010"),[reference,setReference]=useState(""),[total,setTotal]=useState("");
 const [proof,setProof]=useState(null),[confirmed,setConfirmed]=useState(false),[fileKey,setFileKey]=useState(0);
 const [busy,setBusy]=useState(false),[loading,setLoading]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const guard=useRef(false);
 const dirty=Object.values(amounts).some(Boolean);
 async function page(kind,after,signal){
  const q=new URLSearchParams({supplierId});if(after)q.set("after",after);
  const result=await request("/company/procurement/"+kind+"?"+q,"GET",signal);
  if(result.companyId!==String(books.id)||result.supplierId!==supplierId||!Array.isArray(result.rows))throw Error("Supplier statement identity mismatch.");
  return result;
 }
 function resetForm(){setAmounts({});setReference("");setTotal("");setProof(null);setConfirmed(false);setFileKey(k=>k+1);}
 useEffect(()=>{
  const c=new AbortController();setInvoices(empty);setHistory(empty);setReturns(empty);
  if(!supplierId){setLoading(false);return;}
  setLoading(true);setError("");
  Promise.all([page("payables",null,c.signal),page("payments",null,c.signal),page("returns",null,c.signal)]).then(([a,b,r])=>{
   if(c.signal.aborted)return;setInvoices(a);setHistory(b);setReturns(r);
  }).catch(e=>{if(!c.signal.aborted)setError(e.message);}).finally(()=>{if(!c.signal.aborted)setLoading(false);});
  return()=>c.abort();
 },[books.id,supplierId,revision]);
 async function paginate(kind,after){
  if(guard.current||loading||busy||returnInvoice||(kind==="payables"&&dirty))return;
  guard.current=true;setBusy(true);setError("");
  try{const data=await page(kind,after);(kind==="payables"?setInvoices:kind==="payments"?setHistory:setReturns)(data);}
  catch(e){setError(e.message);}finally{guard.current=false;setBusy(false);}
 }
 async function submit(e){
  e.preventDefault();
  if(guard.current||busy||loading||!books.active||!invoices.postingEnabled||!confirmed||!proof)return;
  const allocations=invoices.rows.filter(r=>amounts[r.id]).map(r=>({invoiceId:r.id,amount:amounts[r.id]}));
  if(!allocations.length){setError("Enter at least one invoice allocation.");return;}
  if(!proof.size||proof.size>5*1024*1024){setError("Choose payment proof PDF up to 5 MB.");return;}
  if(!window.confirm("Record this payment which has already been made? This posts a supplier payable debit and a cash/bank credit. It does not send money."))return;
  guard.current=true;setBusy(true);setError("");setNotice("");
  try{
   const data={companyId:String(books.id),supplierId,fund,reference,total,allocations,confirmPaid:true};
   const result=await request("/company/procurement/payments","POST",undefined,new Blob([JSON.stringify(data),"\n",proof],{type:"application/octet-stream"}));
   if(result.companyId!==String(books.id)||result.payment?.supplierId!==supplierId)throw Error("Payment response mismatch. Refresh the supplier statement.");
   setNotice("Payment recorded: "+result.payment.voucherNumber+".");resetForm();
   try{await onPosted(result.payment);}catch{setError("Payment was recorded. Refresh the supplier statement before posting again.");}
  }catch(e){setError(e.message+" Check payment history before retrying. The original reference and exact details are required for safe recovery.");}
  finally{guard.current=false;setBusy(false);}
 }
 const disabled=busy||loading||!books.active||!invoices.postingEnabled||!!returnInvoice;
 function pagination(kind,data){return <div className="fc-ledger-buttons"><button type="button" className="st-btn" disabled={busy||loading||!!returnInvoice||(kind==="payables"&&dirty)} onClick={()=>paginate(kind,null)}>First page</button><button type="button" className="st-btn" disabled={busy||loading||!!returnInvoice||!data.next||(kind==="payables"&&dirty)} onClick={()=>paginate(kind,data.next)}>Next page</button></div>;}
 return <section className="fc-ledger-action">
  <h3>Supplier statements and payments</h3>
  <p>Controlled purchase invoices only. Legacy balances, GST, advances, supplier refunds and payment corrections are excluded. This records an already completed payment; it does not transfer money.</p>
  <label>Supplier<select value={supplierId} disabled={busy||!!returnInvoice} onChange={e=>{if(dirty&&!window.confirm("Discard unsaved allocations?"))return;select(e.target.value);resetForm();setNotice("");}}><option value="">Select supplier</option>{suppliers.rows.map(s=><option key={s.id} value={s.id}>{s.name}{s.active?"":" (inactive)"}</option>)}</select></label>
  {error&&<p role="alert" className="fc-error">{error}</p>}{notice&&<p role="status">{notice}</p>}
  {loading&&<p role="status">Loading supplier statement…</p>}
  {invoices.summary&&<>
   <h4>{invoices.supplierName}</h4>
   <div className="fc-ledger-buttons"><span>Invoiced: <strong>{money(invoices.summary.billedPaise)}</strong></span><span>Paid: <strong>{money(invoices.summary.paidPaise)}</strong></span><span>Returned: <strong>{money(invoices.summary.returnedPaise)}</strong></span><span>Outstanding: <strong>{money(invoices.summary.duePaise)}</strong></span></div>
   {!invoices.postingEnabled&&<p>Posting disabled outside local testing.</p>}
   <form onSubmit={submit}>
    <div className="st-scroll"><table><thead><tr><th>Invoice</th><th>Invoice date</th><th>Amount</th><th>Paid</th><th>Returned</th><th>Outstanding</th><th>Allocation (₹)</th><th>Return</th></tr></thead><tbody>
    {invoices.rows.map(r=><tr key={r.id}><td>{r.invoiceNumber}<p>{r.voucherNumber}</p></td><td>{r.invoiceDate}</td><td>{money(r.totalPaise)}</td><td>{money(r.paidPaise)}</td><td>{money(r.returnedPaise)}</td><td>{money(r.duePaise)}<p>{r.paymentStatus}</p></td><td>{r.duePaise>0&&<input aria-label={"Allocate payment to "+r.invoiceNumber} inputMode="decimal" disabled={disabled} value={amounts[r.id]||""} onChange={e=>setAmounts({...amounts,[r.id]:e.target.value})}/>}</td><td>{r.duePaise>0&&invoices.postingEnabled&&<button type="button" className="st-btn" disabled={disabled||dirty||!!returnInvoice} onClick={()=>setReturnInvoice(r)}>Return goods</button>}</td></tr>)}
    </tbody></table></div>
    {!invoices.rows.length&&<p>No controlled purchase invoices.</p>}
    {pagination("payables",invoices)}
    {invoices.postingEnabled&&<><div className="fc-ledger-buttons">
     <label>Paid from<select value={fund} disabled={disabled} onChange={e=>setFund(e.target.value)}><option value="1010">Bank</option><option value="1000">Cash</option></select></label>
     <label>Unique payment reference / cash receipt number<input required minLength={3} maxLength={80} value={reference} disabled={disabled} onChange={e=>setReference(e.target.value)}/></label>
     <label>Exact total paid (₹)<input required inputMode="decimal" value={total} disabled={disabled} onChange={e=>setTotal(e.target.value)}/></label>
    </div>
    <label>Private payment proof PDF<input key={fileKey} required type="file" accept="application/pdf,.pdf" disabled={disabled} onChange={e=>setProof(e.target.files?.[0]||null)}/></label>
    <label><input type="checkbox" required checked={confirmed} disabled={disabled} onChange={e=>setConfirmed(e.target.checked)}/> I confirm this payment has already been made and the allocations exactly match the proof.</label>
    <div className="fc-ledger-buttons"><button type="submit" className="st-btn" disabled={disabled||!dirty||!confirmed||!proof}>{busy?"Recording…":"Record supplier payment"}</button><button type="button" className="st-btn" disabled={busy} onClick={resetForm}>Clear form</button></div></>}
   </form>
   <h4>Payment history</h4>
   <div className="st-scroll"><table><thead><tr><th>Voucher</th><th>Posted (IST)</th><th>Reference</th><th>Fund</th><th>Amount</th><th>Invoice allocations</th></tr></thead><tbody>{history.rows.map(p=><tr key={p.id}><td>{p.voucherNumber}</td><td>{new Date(p.postedAt).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})}</td><td>{p.reference}</td><td>{p.fund==="1010"?"Bank":"Cash"}</td><td>{money(p.totalPaise)}</td><td><ul>{p.allocations.map(a=><li key={a.invoiceId}>{a.invoiceNumber||a.invoiceId} · {money(a.amountPaise)}</li>)}</ul></td></tr>)}</tbody></table></div>
   {!history.rows.length&&<p>No recorded supplier payments.</p>}{pagination("payments",history)}
   {returnInvoice&&<PurchaseReturnForm key={returnInvoice.id} books={books} invoice={returnInvoice} request={request} money={money}
     onClose={()=>setReturnInvoice(null)} onPosted={async row=>{setReturnInvoice(null);setNotice("Purchase return posted: "+row.voucherNumber);try{await onPosted(row);}catch{setError("Return was posted. Refresh supplier statement.");}}}/>}
   <h4>Purchase return history</h4>
   <div className="st-scroll"><table><thead><tr><th>Debit note</th><th>Original invoice</th><th>Voucher</th><th>Credit amount</th><th>Returned items</th></tr></thead><tbody>{returns.rows.map(r=><tr key={r.id}><td>{r.noteNumber}</td><td>{r.invoiceNumber}</td><td>{r.voucherNumber}</td><td>{money(r.totalPaise)}</td><td>{r.lines.length}</td></tr>)}</tbody></table></div>
   {!returns.rows.length&&<p>No recorded purchase returns.</p>}{pagination("returns",returns)}
  </>}
 </section>;
}
