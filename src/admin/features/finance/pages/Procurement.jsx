import {useEffect,useRef,useState} from "react";
import PurchaseInvoiceForm from "../components/PurchaseInvoiceForm";
import SupplierPayments from "../components/SupplierPayments";

const supplierTypes=["WHOLESALER","FARMER","DISTRIBUTOR","MANUFACTURER","LOCAL_VENDOR","OTHER"];
const emptyLine=()=>({inventoryId:"",quantity:"",amount:""});
const emptyPage={rows:[],next:null};

export default function Procurement({books,request,money,posted}){
 const [supplier,setSupplier]=useState({name:"",type:"WHOLESALER",phone:""});
 const [suppliers,setSuppliers]=useState(emptyPage),[branches,setBranches]=useState(emptyPage),[items,setItems]=useState(emptyPage),[drafts,setDrafts]=useState(emptyPage);
 const [supplierId,setSupplierId]=useState(""),[branchId,setBranchId]=useState("");
 const [lines,setLines]=useState([emptyLine()]),[notes,setNotes]=useState("");
 const [busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[itemLoading,setItemLoading]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [invoiceDraft,setInvoiceDraft]=useState(null);
 const keys=useRef({supplier:null,draft:null}),guard=useRef(false);
 const page=async(kind,after,signal,branch="")=>{
  const query=new URLSearchParams();
  if(after)query.set("after",after);
  if(kind==="items")query.set("branchId",branch);
  const result=await request("/company/procurement/"+kind+(query.size?"?"+query:""),"GET",signal);
  if(String(result.companyId)!==String(books.id)||!Array.isArray(result.rows))throw Error("Procurement company response mismatch.");
  return result;
 };
 async function refresh(signal){
  const [s,b,d]=await Promise.all([page("suppliers",null,signal),page("branches",null,signal),page("drafts",null,signal)]);
  if(signal?.aborted)return;
  setSuppliers(s);setBranches(b);setDrafts(d);
 }
 useEffect(()=>{
  const c=new AbortController();setLoading(true);
  refresh(c.signal).catch(e=>{if(!c.signal.aborted)setError(e.message);}).finally(()=>{if(!c.signal.aborted)setLoading(false);});
  return()=>c.abort();
 },[books.id]);
 useEffect(()=>{
  const c=new AbortController();
  setItems(emptyPage);setLines([emptyLine()]);
  if(branchId){setItemLoading(true);page("items",null,c.signal,branchId).then(result=>{if(!c.signal.aborted)setItems(result);}).catch(e=>{if(!c.signal.aborted)setError(e.message);}).finally(()=>{if(!c.signal.aborted)setItemLoading(false);});}
  else setItemLoading(false);
  return()=>c.abort();
 },[books.id,branchId]);
 async function next(kind,after,set,branch=""){
  if(guard.current)return;
  guard.current=true;setBusy(true);setError("");
  try{const result=await page(kind,after,undefined,branch);set(result);
   if(kind==="suppliers")setSupplierId("");
   if(kind==="branches")setBranchId("");
   if(kind==="items")setLines([emptyLine()]);
  }catch(e){setError(e.message);}finally{guard.current=false;setBusy(false);}
 }
 const changeLine=(index,key,value)=>setLines(old=>old.map((line,i)=>i===index?{...line,[key]:value}:line));
 async function save(kind,event){
  event.preventDefault();
  if(guard.current||!books.active||loading||itemLoading)return;
  guard.current=true;setBusy(true);setError("");setNotice("");
  try{
   keys.current[kind]??=crypto.randomUUID();
   const input=kind==="supplier"?supplier:{supplierId,branchId,lines,notes};
   const result=await request("/company/procurement/"+(kind==="supplier"?"suppliers":"drafts"),"POST",undefined,
    new Blob([JSON.stringify({companyId:String(books.id),requestKey:keys.current[kind],...input})],{type:"application/json"}));
   if(String(result.companyId)!==String(books.id))throw Error("Company changed. Refresh before retrying.");
   keys.current[kind]=null;
   if(kind==="supplier")setSupplier({name:"",type:"WHOLESALER",phone:""});
   else {setLines([emptyLine()]);setNotes("");}
   setNotice(kind==="supplier"?"Supplier saved. No financial opening balance posted.":"Purchase draft saved. No stock received or liability posted.");
   await refresh();
  }catch(e){setError(e.message+" Check the list before retrying; the same request key is retained in this session.");}
  finally{guard.current=false;setBusy(false);}
 }
 async function receive(draft){
  if(guard.current||!books.active||loading||itemLoading||draft.status!=="DRAFT")return;
  if(!window.confirm("Confirm that every listed item and its full quantity has physically arrived. This increases available stock once. No supplier invoice or financial journal will be posted. Continue?"))return;
  guard.current=true;setBusy(true);setError("");setNotice("");
  try{
   const result=await request("/company/procurement/receipts","POST",undefined,
    new Blob([JSON.stringify({companyId:String(books.id),draftId:draft.id,confirm:true})],{type:"application/json"}));
   if(String(result.companyId)!==String(books.id)||result.receipt?.id!==draft.id)throw Error("Receipt response mismatch.");
   setNotice("Stock received: "+result.receipt.number+". Supplier invoice and valuation remain pending.");
   await refresh();
  }catch(e){setError(e.message+" Refresh saved drafts before retrying. Each draft permits only one full receipt.");}
  finally{guard.current=false;setBusy(false);}
 }
 const disabled=busy||loading||!books.active;
 function pagination(kind,data,set,branch){
  return <div className="fc-ledger-buttons">
   <button type="button" className="st-btn" disabled={busy||loading||itemLoading} onClick={()=>next(kind,null,set,branch)}>First page</button>
   <button type="button" className="st-btn" disabled={busy||loading||itemLoading||!data.next} onClick={()=>next(kind,data.next,set,branch)}>Next page</button>
  </div>;
 }
 return <section className="fc-ledger-action">
  <h2>Procurement</h2>
  <p>Supplier registration, purchase drafts, full goods receipts and controlled test invoice posting. Estimated draft amounts are never posted as inventory cost.</p>
  {error&&<p role="alert" className="fc-error">{error}</p>}{notice&&<p role="status">{notice}</p>}
  {!books.active&&<p role="alert">Company inactive. Saves are disabled.</p>}
  <h3>Register supplier</h3>
  <form onSubmit={e=>save("supplier",e)}>
   <div className="fc-ledger-buttons">
    <label>Supplier name<input required minLength={2} maxLength={120} value={supplier.name} disabled={disabled} onChange={e=>setSupplier({...supplier,name:e.target.value})}/></label>
    <label>Supplier type<select value={supplier.type} disabled={disabled} onChange={e=>setSupplier({...supplier,type:e.target.value})}>{supplierTypes.map(type=><option key={type}>{type}</option>)}</select></label>
    <label>Phone (optional)<input type="tel" maxLength={16} value={supplier.phone} disabled={disabled} onChange={e=>setSupplier({...supplier,phone:e.target.value})}/></label>
    <button type="submit" className="st-btn" disabled={disabled}>Save supplier</button>
   </div>
  </form>
  <div className="st-scroll"><table><thead><tr><th>Supplier</th><th>Code</th><th>Type</th><th>Status</th></tr></thead><tbody>{suppliers.rows.map(s=><tr key={s.id}><td>{s.name}</td><td>{s.code||"—"}</td><td>{s.type}</td><td>{s.active?"Active":"Inactive"}</td></tr>)}</tbody></table></div>
  {pagination("suppliers",suppliers,setSuppliers)}
  <h3>New purchase draft</h3>
  <form onSubmit={e=>save("draft",e)}>
   <div className="fc-ledger-buttons">
    <label>Supplier<select required disabled={disabled} value={supplierId} onChange={e=>setSupplierId(e.target.value)}><option value="">Select supplier</option>{suppliers.rows.filter(s=>s.active).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
    <label>Own branch<select required disabled={disabled} value={branchId} onChange={e=>setBranchId(e.target.value)}><option value="">Select branch</option>{branches.rows.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
   </div>
   {pagination("branches",branches,setBranches)}
   {branchId&&!itemLoading&&!items.rows.length&&<p>No eligible base-unit inventory listings. Configure a company-owned product listing with zero stock if necessary; do not enter stock merely to create a draft.</p>}
   {itemLoading&&<p role="status">Loading branch stock listings…</p>}
   {branchId&&pagination("items",items,setItems,branchId)}
   {lines.map((line,index)=><div className="fc-ledger-buttons" key={index}>
    <label>Stock item<select required value={line.inventoryId} disabled={disabled||itemLoading} onChange={e=>changeLine(index,"inventoryId",e.target.value)}><option value="">Select item</option>{items.rows.map(item=><option key={item.id} value={item.id} disabled={lines.some((l,i)=>i!==index&&l.inventoryId===item.id)}>{item.name} ({item.unit})</option>)}</select></label>
    <label>Quantity (base units)<input required inputMode="numeric" pattern="[1-9][0-9]{0,8}" value={line.quantity} disabled={disabled} onChange={e=>changeLine(index,"quantity",e.target.value)}/></label>
    <label>Line amount (₹)<input required inputMode="decimal" value={line.amount} disabled={disabled} onChange={e=>changeLine(index,"amount",e.target.value)}/></label>
    <button type="button" className="st-btn" disabled={disabled||lines.length===1} onClick={()=>setLines(old=>old.filter((_,i)=>i!==index))}>Remove</button>
   </div>)}
   <button type="button" className="st-btn" disabled={disabled||itemLoading||lines.length>=Math.min(50,items.rows.length)} onClick={()=>setLines(old=>[...old,emptyLine()])}>Add line</button>
   <label>Notes<input maxLength={250} value={notes} disabled={disabled} onChange={e=>setNotes(e.target.value)}/></label>
   <button type="submit" className="st-btn" disabled={disabled||itemLoading||!supplierId||!branchId||lines.some(l=>!l.inventoryId)}>Save purchase draft</button>
  </form>
  <h3>Saved purchase drafts</h3>
  <div className="st-scroll"><table><thead><tr><th>Draft number</th><th>Status</th><th>Items</th><th>Estimated goods value</th><th>Goods receipt</th></tr></thead><tbody>{drafts.rows.map(d=><tr key={d.id}><td><details><summary>{d.number}</summary><p>Supplier: {suppliers.rows.find(s=>s.id===d.supplierId)?.name||d.supplierId}</p><p>Branch: {branches.rows.find(b=>b.id===d.branchId)?.name||d.branchId}</p><ul>{d.items.map((item,i)=><li key={i}>{item.name} · {item.quantity} {item.unit} · {money(item.amountPaise)}</li>)}</ul></details></td><td>{d.status}</td><td>{d.itemCount}</td><td>{money(d.totalPaise)}</td><td>{d.receipt?<><strong>{d.receipt.number}</strong>{d.receipt.invoice?<p>Invoice {d.receipt.invoice.invoiceNumber} · {money(d.receipt.invoice.totalPaise)} · {d.receipt.invoice.voucherNumber} · {d.receipt.invoice.paymentStatus} · Due {money(d.receipt.invoice.duePaise)}</p>:<><p>Invoice not posted</p>{drafts.invoicePostingEnabled&&<button type="button" className="st-btn" disabled={disabled||!!invoiceDraft} onClick={()=>setInvoiceDraft(d)}>Post supplier invoice</button>}</>}</>:<button type="button" className="st-btn" disabled={disabled||itemLoading||d.status!=="DRAFT"} onClick={()=>receive(d)}>Receive full delivery</button>}</td></tr>)}</tbody></table></div>
  {pagination("drafts",drafts,setDrafts)}
  {invoiceDraft&&<PurchaseInvoiceForm key={invoiceDraft.id} draft={invoiceDraft} books={books} request={request} money={money}
   onClose={()=>setInvoiceDraft(null)} onSaved={async invoice=>{setInvoiceDraft(null);setNotice("Invoice posted: "+invoice.voucherNumber+". Payable recorded; no payment made.");posted?.(invoice);await refresh();}}/>}
 <SupplierPayments books={books} suppliers={suppliers} request={request} money={money} revision={drafts} onPosted={async payment=>{posted?.(payment);await refresh();}}/>
 </section>;
}
