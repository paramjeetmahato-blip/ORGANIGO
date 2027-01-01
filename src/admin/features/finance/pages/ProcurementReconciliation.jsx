import {useEffect,useState} from "react";

const statuses={
 MATCHED_CONTROLLED:"Controlled purchase balances match",
 NO_CONTROLLED_ACTIVITY:"No controlled purchases recorded",
 PENDING_COVERAGE:"Pending inventory or goods receipt coverage",
 REVIEW_REQUIRED:"Exceptions require review"
};
const labels={
 INVALID_INVOICE_TOTALS:"Invalid invoice totals",INVALID_RETURN_TOTALS:"Invalid return totals",INVALID_PAYMENT_TOTALS:"Invalid payment totals",
 JOURNAL_OR_PROOF_MISMATCH:"Journal or proof does not match source",RECEIPT_MISMATCH:"Invoice and goods receipt mismatch",
 SOURCE_MOVEMENT_MISMATCH:"Missing or incorrect source stock movement",INVENTORY_IDENTITY_MISMATCH:"Inventory identity mismatch",
 RETURN_INVOICE_MISMATCH:"Return invoice or supplier mismatch",RETURN_ITEM_MISMATCH:"Return item mismatch",
 PAYMENT_INVOICE_MISMATCH:"Payment invoice or supplier mismatch",NEGATIVE_INVOICE_DUE:"Invoice overallocated",
 RETURN_COST_MISMATCH:"Return cost mismatch",ORPHAN_CONTROLLED_JOURNAL:"Controlled journal has no source",
 INVALID_COST_POSITION:"Invalid cost position",COST_POSITION_MISMATCH:"Cost position differs from purchases and returns",
 PHYSICAL_STOCK_MISMATCH:"Physical stock differs from cost position",MOVEMENT_HISTORY_MISMATCH:"Unreconciled stock movements",
 MISSING_COST_POSITION:"Missing cost position",INVENTORY_CONTROL_DIFFERENCE:"Inventory ledger does not match cost positions",
 PAYABLE_CONTROL_DIFFERENCE:"Supplier payable ledger does not match invoices"
};
export default function ProcurementReconciliation({books,request,money}){
 const [page,setPage]=useState(1),[revision,setRevision]=useState(0),[data,setData]=useState(null),[error,setError]=useState(""),[busy,setBusy]=useState(true);
 useEffect(()=>{
  const controller=new AbortController();
  setBusy(true);setData(null);setError("");
  request("/company/procurement-reconciliation?valuationPage="+page,"GET",AbortSignal.any([controller.signal,AbortSignal.timeout(45000)]))
   .then(r=>{
    if(controller.signal.aborted)return;
    if(String(r.companyId)!==String(books.id)||r.readOnly!==true||r.coverage!=="CONTROLLED_PURCHASES_CURRENT_SNAPSHOT"||
       !Object.hasOwn(statuses,r.status)||!r.counts||!r.amounts||!Array.isArray(r.exceptions)||!r.valuation||r.valuation.page!==page||!Array.isArray(r.valuation.rows))throw Error("Invalid reconciliation response.");
    setData(r);
   }).catch(e=>{if(!controller.signal.aborted)setError(e.message);})
   .finally(()=>{if(!controller.signal.aborted)setBusy(false);});
  return()=>controller.abort();
 },[books.id,request,revision,page]);
 const rows=data?[
  ["Purchase invoices",data.amounts.purchased],["Acknowledged purchase returns",data.amounts.returned],
  ["Supplier payments",data.amounts.paid],["Controlled supplier outstanding",data.amounts.due],
  ["Supplier payable ledger (credit balance)",data.amounts.payableGL],["Payable difference (ledger − outstanding)",data.amounts.payableDifference],
  ["Expected stock value (invoices − returns)",data.amounts.expectedCost],["Recorded cost positions",data.amounts.costed],
  ["Inventory ledger (debit balance)",data.amounts.inventoryGL],["Inventory difference (ledger − positions)",data.amounts.inventoryDifference]
 ]:[];
 return <section className="fc-ledger-action">
  <h2>Stock & supplier payable reconciliation</h2>
  <p>Current company snapshot · Read-only. Controlled purchase invoices, returns and payments only. Not a stocktake, historical report or authorization to release held inventory.</p>
  <button type="button" className="st-btn" disabled={busy} onClick={()=>setRevision(n=>n+1)}>Refresh reconciliation</button>
  {busy&&<p role="status">Checking source documents, stock and control ledgers…</p>}
  {error&&<p role="alert" className="fc-error">{error}</p>}
  {data&&<>
   <p role="status"><strong>{statuses[data.status]}</strong></p>
   <p>Invoices: {data.counts.invoices} · Returns: {data.counts.returns} · Payments: {data.counts.payments} · Cost positions: {data.counts.costPositions}</p>
   <div className="st-scroll"><table><thead><tr><th>Reconciliation</th><th>Amount</th></tr></thead>
    <tbody>{rows.map(([label,value])=><tr key={label}><td>{label}</td><td>{money(value)}</td></tr>)}</tbody></table></div>
   <p>Goods receipts awaiting invoice: {data.counts.unbilledReceipts} · Stock records without cost position: {data.counts.stockWithoutCostPosition}</p>
   <h3>Inventory carrying value · item-wise</h3>
   <p>Controlled cost positions only. Average cost shown per kg, litre or piece is rounded for display; actual ledger values use exact paise. Record match alone does not authorize sale or release held stock.</p>
   <div className="st-scroll"><table>
    <thead><tr><th>Item / inventory ID</th><th>Branch</th><th>Physical qty</th><th>Costed qty</th><th>Carrying value</th><th>Average cost</th><th>Record check</th></tr></thead>
    <tbody>{data.valuation.rows.map(r=><tr key={r.id}>
     <td>{r.name||r.productId}<div><small>{r.id}</small></div></td>
     <td>{r.branchName||r.branchId}</td>
     <td>{r.physicalQuantity??"—"} {r.unit}</td>
     <td>{r.costedQuantity??"—"} {r.unit}</td>
     <td>{money(r.carryingPaise)}</td>
     <td>{r.rate?.paise!=null?money(r.rate.paise)+" / "+r.rate.unit:"—"}</td>
     <td>{r.recordStatus==="MATCHED_RECORD"?"Matched record":"Review required"}</td>
    </tr>)}</tbody>
   </table></div>
   {!data.valuation.rows.length&&<p>No controlled cost positions on this page.</p>}
   <div className="fc-ledger-buttons">
    <button type="button" className="st-btn" disabled={busy||page<=1} onClick={()=>setPage(p=>p-1)}>Previous</button>
    <span>Page {page} of {Math.max(1,Math.ceil(data.valuation.total/data.valuation.pageSize))} · {data.valuation.total} cost positions</span>
    <button type="button" className="st-btn" disabled={busy||!data.valuation.hasMore} onClick={()=>setPage(p=>p+1)}>Next</button>
   </div>
   <h3>Exceptions ({data.exceptions.reduce((n,e)=>n+e.count,0)})</h3>
   {data.exceptions.length?<div className="st-scroll"><table><thead><tr><th>Check</th><th>Count</th><th>Sample record IDs</th></tr></thead><tbody>
    {data.exceptions.map(e=><tr key={e.code}><td>{labels[e.code]||e.code}</td><td>{e.count}</td><td>{e.samples.join(", ")||"—"}</td></tr>)}
   </tbody></table></div>:<p>No exceptions detected in the checked records.</p>}
   <p>Legacy inventory, opening balances, GST, customer receivables and bank reconciliation are not certified by this review. No transactions are posted.</p>
  </>}
 </section>;
}
