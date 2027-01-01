import {useRef,useState} from "react";

export default function PurchaseInvoiceForm({draft,books,request,money,onSaved,onClose}){
 const [number,setNumber]=useState(""),[date,setDate]=useState(""),[total,setTotal]=useState("");
 const [amounts,setAmounts]=useState(()=>Object.fromEntries(draft.items.map(item=>[item.inventoryId,""])));
 const [confirmed,setConfirmed]=useState(false),[pdf,setPdf]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const guard=useRef(false);
 async function submit(e){
  e.preventDefault();
  if(guard.current||!books.active||!confirmed||!pdf)return;
  if(pdf.size>5*1024*1024){setError("Maximum PDF size is 5 MB.");return;}
  if(!window.confirm("Post this exact supplier invoice? Inventory and supplier payable will be increased. No payment will be made. These items will be held from stock changes until outbound accounting is implemented."))return;
  guard.current=true;setBusy(true);setError("");
  try{
   const data={companyId:String(books.id),receiptId:draft.id,invoiceNumber:number,invoiceDate:date,total,confirmNoSeparateCharges:confirmed,
    lines:draft.items.map(item=>({inventoryId:item.inventoryId,amount:amounts[item.inventoryId]}))};
   const result=await request("/company/procurement/invoices","POST",undefined,new Blob([JSON.stringify(data),"\n",pdf],{type:"application/octet-stream"}));
   if(result.companyId!==String(books.id)||result.invoice?.id!==draft.id)throw Error("Invoice response mismatch. Refresh the drafts.");
   await onSaved(result.invoice);
  }catch(error){setError(error.message+" Check saved drafts before retrying; an identical invoice cannot post twice.");}
  finally{guard.current=false;setBusy(false);}
 }
 return <form onSubmit={submit} className="fc-ledger-action">
  <h3>Post supplier invoice · {draft.receipt.number}</h3>
  <p>Local testing only. Supported: full GRN invoice, exact goods values, no separately charged taxes or other charges. Do not enter a tax invoice with omitted charges. Costed items are restricted until outbound accounting is connected.</p>
  <div className="fc-ledger-buttons">
   <label>Supplier invoice number<input required maxLength={80} value={number} disabled={busy} onChange={e=>setNumber(e.target.value)}/></label>
   <label>Supplier invoice date<input required type="date" value={date} disabled={busy} onChange={e=>setDate(e.target.value)}/></label>
  </div>
  {draft.items.map(item=><div className="fc-ledger-buttons" key={item.inventoryId}>
   <span>{item.name} · {item.quantity} {item.unit} · estimate {money(item.amountPaise)}</span>
   <label>Actual invoice line total (₹)<input required inputMode="decimal" value={amounts[item.inventoryId]} disabled={busy} onChange={e=>setAmounts({...amounts,[item.inventoryId]:e.target.value})}/></label>
  </div>)}
  <label>Actual invoice total (₹)<input required inputMode="decimal" value={total} disabled={busy} onChange={e=>setTotal(e.target.value)}/></label>
  <label>Private invoice PDF<input type="file" required accept="application/pdf,.pdf" disabled={busy} onChange={e=>setPdf(e.target.files?.[0]||null)}/></label>
  <label><input type="checkbox" required checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/> I verified the full receipt, exact invoice amounts, and absence of separately charged tax or other charges.</label>
  {error&&<p role="alert" className="fc-error">{error}</p>}
  <div className="fc-ledger-buttons"><button type="submit" className="st-btn" disabled={busy||!confirmed||!pdf}>{busy?"Posting…":"Post invoice"}</button><button type="button" className="st-btn" disabled={busy} onClick={onClose}>Close</button></div>
 </form>;
}
