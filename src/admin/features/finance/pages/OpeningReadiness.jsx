import {useEffect,useState} from "react";
import "../styles/GeneralJournal.css";
export default function OpeningReadiness({books,request,money}){
 const [data,setData]=useState(null),[values,setValues]=useState({}),[busy,setBusy]=useState(false),[error,setError]=useState(""),[review,setReview]=useState(null),[revision,refresh]=useState(0);
 useEffect(()=>{
  const ctrl=new AbortController();
  setData(null);setValues({});setReview(null);setError("");
  request("/company/opening-readiness","GET",ctrl.signal).then(result=>{
   if(!ctrl.signal.aborted){if(result.companyId!==String(books.id)||result.reviewOnly!==true)throw Error("Company review could not be verified.");setData(result);}
  }).catch(e=>{if(!ctrl.signal.aborted)setError(e.message);});
  return ()=>ctrl.abort();
 },[books.id,request,revision]);
 const snapshot=data?.snapshot,signals=data?.signals;
 const unresolved=snapshot?.rows.some(r=>!r.eligible);
 const canReview=data?.openingState?.status==="AVAILABLE"&&books.active&&!snapshot?.truncated&&!unresolved&&snapshot?.rows.length>0;
 async function preview(e){
  e.preventDefault();if(busy||!canReview)return;
  setBusy(true);setError("");setReview(null);
  try{
   const body=new Blob([JSON.stringify({companyId:String(books.id),snapshotKey:snapshot.key,values:snapshot.rows.map(row=>({inventoryId:row.id,value:values[row.id]||""}))})],{type:"application/json"});
   const result=await request("/company/opening-readiness/preview","POST",undefined,body);
   if(!result.reviewOnly||result.postingAllowed!==false||result.snapshotKey!==snapshot.key)throw Error("Valuation response could not be verified.");
   setReview(result);
  }catch(e){setError(e.message);}
  finally{setBusy(false);}
 }
 return <section className="fb-box gj-panel">
  <small>{books.name} · OPENING PREPARATION</small>
  <h2>Opening Subledger Review</h2>
  <p>Review source records before accounting cutover. This page never posts journals or changes inventory, invoices or tax balances.</p>
  <button type="button" className="st-btn" disabled={busy} onClick={()=>refresh(n=>n+1)}>Refresh source records</button>
  {error&&<p role="alert" className="fc-error">{error}</p>}
  {!data&&!error&&<p role="status">Loading company source records…</p>}
  {signals&&<>
   <div className="gj-totals">
    <div>Non-own or unresolved branch stock <strong>{signals.otherBranchStockRecords}</strong></div>
    <div>Supplier opening records <strong>{signals.supplierOpeningRecords}</strong></div>
    <div>Received purchase dues <strong>{signals.receivedPurchaseDues}</strong></div>
    <div>Goods receipts awaiting invoice posting <strong>{signals.unbilledGoodsReceipts}</strong></div>
    <div>Delivered payment exceptions <strong>{signals.deliveredPaymentExceptions}</strong></div>
   </div>
   <p>Supplier opening records may overlap invoice dues. Delivered payment exceptions are not automatically receivables. GST requires registration-wise tax evidence. None of these counts is a posted opening balance.</p>
   <h3>Company-owned inventory valuation</h3>
   <p>Enter the verified total carrying value for each stock record, not the sale price or a per-pack rate. Keep the supporting valuation and physical stock evidence. Inactive stock may still be company property. Non-own or unresolved branch stock is excluded from this review.</p>
   {snapshot.truncated&&<p role="alert">Inventory exceeds the current review limit. A batch cutover is required; valuation review blocked.</p>}
   {unresolved&&<p role="alert">Unresolved stock ownership, base unit, variant or quantity detected. Resolve before review.</p>}
   {data.openingState.status!=="AVAILABLE"&&<p role="status">Opening window is closed. Source records are visible for review only.</p>}
   <form onSubmit={preview}>
    <div className="st-scroll"><table><thead><tr><th>Branch</th><th>Product</th><th>Base quantity</th><th>Status</th><th>Verified total value (₹)</th></tr></thead><tbody>
     {snapshot.rows.map(row=><tr key={row.id}><td>{row.branch}</td><td>{row.product}{row.variantId&&<small> · Variant …{row.variantId.slice(-6)}</small>}</td><td>{row.quantity} {row.unit}</td><td>{row.eligible?(row.active?"Review":"Inactive · review"):"Resolve source"}</td><td><input required disabled={!canReview||busy||!row.eligible} inputMode="decimal" aria-label={"Verified carrying value: "+row.product+" "+row.branch} value={values[row.id]||""} onChange={e=>{setReview(null);setValues(v=>({...v,[row.id]:e.target.value}));}}/></td></tr>)}
    </tbody></table></div>
    {!snapshot.rows.length&&<p>No nonzero stock records in company-owned branches.</p>}
    <button className="fb-primary" disabled={!canReview||busy} type="submit">{busy?"Checking snapshot…":"Verify inventory valuation"}</button>
   </form>
   {review&&<div role="status" className="fb-review"><h3>Inventory valuation reviewed</h3><p>{review.rowCount} stock records · {money(review.inventoryValuePaise)} proposed opening inventory value.</p><p>Not posted. Dedicated inventory accounting cutover is still required.</p></div>}
  </>}
 </section>;
}
