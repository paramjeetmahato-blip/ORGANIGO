import {useEffect,useRef,useState} from "react";

export default function PurchaseReturnForm({books,invoice,request,money,onClose,onPosted}){
 const [data,setData]=useState(null),[quantities,setQuantities]=useState({}),[note,setNote]=useState(""),[total,setTotal]=useState("");
 const [pdf,setPdf]=useState(null),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const guard=useRef(false);
 useEffect(()=>{
  const c=new AbortController();setError("");
  request("/company/procurement/return-items?invoiceId="+encodeURIComponent(invoice.id),"GET",c.signal).then(result=>{
   if(c.signal.aborted)return;
   if(result.companyId!==String(books.id)||result.invoiceId!==invoice.id||!Array.isArray(result.rows))throw Error("Return item response mismatch.");
   setData(result);
  }).catch(e=>{if(!c.signal.aborted)setError(e.message);});
  return()=>c.abort();
 },[books.id,invoice.id]);
 let computed=0n,valid=true;
 for(const row of data?.rows||[]){
  const q=quantities[row.inventoryId];if(!q)continue;
  if(!/^[1-9][0-9]{0,8}$/.test(q)||Number(q)>row.quantity-row.returnedQuantity){valid=false;continue;}
  const amount=BigInt(row.amountPaise)*BigInt(row.returnedQuantity+Number(q))/BigInt(row.quantity)-BigInt(row.returnedPaise);
  if(amount<=0n)valid=false;computed+=amount;
 }
 if(data&&computed>BigInt(data.duePaise))valid=false;
 async function submit(e){
  e.preventDefault();
  if(guard.current||busy||!data?.postingEnabled||!books.active||!valid||computed<=0n||!confirmed||!pdf)return;
  if(pdf.size>5*1024*1024){setError("Maximum PDF size is 5 MB.");return;}
  if(!window.confirm("Confirm these goods have actually been returned and the supplier has acknowledged the exact debit note? This reduces stock, inventory cost and unpaid payable."))return;
  guard.current=true;setBusy(true);setError("");
  try{
   const metadata={companyId:String(books.id),invoiceId:invoice.id,noteNumber:note,total,confirmReturned:confirmed,
    lines:data.rows.filter(r=>quantities[r.inventoryId]).map(r=>({inventoryId:r.inventoryId,quantity:quantities[r.inventoryId]}))};
   const result=await request("/company/procurement/returns","POST",undefined,new Blob([JSON.stringify(metadata),"\n",pdf],{type:"application/octet-stream"}));
   if(result.companyId!==String(books.id)||result.purchaseReturn?.invoiceId!==invoice.id)throw Error("Return response mismatch. Check return history.");
   await onPosted(result.purchaseReturn);
  }catch(e){setError(e.message+" Check return history before retrying with the same note number and original details.");}
  finally{guard.current=false;setBusy(false);}
 }
 return <form className="fc-ledger-action" onSubmit={submit}>
  <h4>Purchase return · {invoice.invoiceNumber}</h4>
  <p>Testing only. Return already delivered to supplier, supported original-cost amount without separate tax or charges. Supplier refunds or credits exceeding unpaid balance are not supported.</p>
  {error&&<p role="alert" className="fc-error">{error}</p>}
  {!data&&!error&&<p role="status">Loading invoice return items…</p>}
  {data&&<>
   <p>Unpaid balance: {money(data.duePaise)}</p>
   <div className="st-scroll"><table><thead><tr><th>Item</th><th>Invoiced</th><th>Previously returned</th><th>Original cost</th><th>Return quantity</th></tr></thead><tbody>{data.rows.map(row=><tr key={row.inventoryId}><td>{row.name}</td><td>{row.quantity} {row.unit}</td><td>{row.returnedQuantity}</td><td>{money(row.amountPaise)}</td><td><input aria-label={"Return quantity for "+row.name} inputMode="numeric" pattern="[1-9][0-9]{0,8}" disabled={busy||row.returnedQuantity===row.quantity} value={quantities[row.inventoryId]||""} onChange={e=>setQuantities({...quantities,[row.inventoryId]:e.target.value})}/></td></tr>)}</tbody></table></div>
   <p>Calculated original-cost credit: <strong>{money(computed)}</strong>{!valid&&" — exceeds permitted quantity or unpaid balance."}</p>
   <label>Unique acknowledged debit note number<input required minLength={3} maxLength={80} value={note} disabled={busy} onChange={e=>setNote(e.target.value)}/></label>
   <label>Exact acknowledged amount (₹)<input required inputMode="decimal" value={total} disabled={busy} onChange={e=>setTotal(e.target.value)}/></label>
   <label>Private supplier acknowledgement / debit note PDF<input type="file" accept="application/pdf,.pdf" required disabled={busy} onChange={e=>setPdf(e.target.files?.[0]||null)}/></label>
   <label><input type="checkbox" required checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/> Goods have physically been returned and the supplier acknowledged the exact original-cost credit. No separate tax or charges.</label>
  </>}
  <div className="fc-ledger-buttons"><button type="submit" className="st-btn" disabled={busy||!data?.postingEnabled||!books.active||!valid||computed<=0n||!confirmed||!pdf}>{busy?"Posting…":"Post purchase return"}</button><button type="button" className="st-btn" disabled={busy} onClick={onClose}>Close</button></div>
 </form>;
}
