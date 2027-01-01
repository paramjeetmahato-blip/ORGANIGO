import {useRef,useState} from "react";
import {usePendingTransaction} from "./CompanyBooks";
import {claimPending,readPending,releasePending,PENDING_UNAVAILABLE} from "../utils/pendingTransaction";
import {journalTotals,journalPaise,MAX_JOURNAL_LINES} from "../utils/generalJournalDraft";
import "../styles/GeneralJournal.css";
const initial=()=>[{code:"",side:"DEBIT",amount:""},{code:"",side:"CREDIT",amount:""}];
export default function GeneralJournal({books,accounts,request,money,posted,opening=false}){
 const [lines,setLines]=useState(initial);
 const [ownerAmounts,setOwnerAmounts]=useState({});
 const endpoint=opening?"/company/opening-balance":"/company/general-journal";
 const canPost=books.active&&(!opening||books.openingBalance?.status==="AVAILABLE");
 const [description,setDescription]=useState("");const [externalReference,setExternalReference]=useState("");
 const [file,setFile]=useState(null),[preview,setPreview]=useState(null),[error,setError]=useState(""),[message,setMessage]=useState(""),[busy,setBusy]=useState(false);
 const pending=usePendingTransaction(books.id),lock=useRef(false),draft=useRef(null),sent=useRef(null),fileInput=useRef(null);
 const choices=accounts.filter(a=>(opening?a.openingBalanceAllowed:a.generalJournalAllowed)===true&&a.isActive);
 const totals=journalTotals(lines,new Set(choices.map(a=>a.code)));
 const change=(i,k,v)=>setLines(rows=>rows.map((row,j)=>i===j?{...row,[k]:v}:row));
 const capitalLine=opening&&lines.some(l=>l.code==="3000");
 const sideValid=!opening||lines.every(l=>{const a=choices.find(x=>x.code===l.code);return a&&(a.code==="3010"||(a.type==="ASSET"?l.side==="DEBIT":l.side==="CREDIT"));});
 const allocations=capitalLine?books.people.filter(p=>String(ownerAmounts[p.id]??"").trim()!=="").map(p=>({contributorId:p.id,amount:ownerAmounts[p.id]})):[];
 const allocated=allocations.reduce((sum,a)=>sum+(journalPaise(a.amount)||0n),0n);
 const capitalAmount=journalPaise(lines.find(l=>l.code==="3000")?.amount)||0n;
 const allocationReady=!capitalLine||allocations.length>0&&allocations.length<=100&&allocations.every(a=>journalPaise(a.amount)!==null)&&allocated===capitalAmount;
 const ready=totals.balanced&&sideValid&&(!opening||allocationReady&&!!file);
 const disabled=busy||!canPost||!!pending||!!preview;
 function clear(){draft.current=null;sent.current=null;setPreview(null);setLines(initial());setDescription("");setExternalReference("");setOwnerAmounts({});setFile(null);if(fileInput.current)fileInput.current.value="";}
 async function confirmed(key,result){
  if(!result.id||!result.reference||!result.voucherNumber||result.voucherType!=="JRN"){
   // Recovery may refer to an older manual request from another entry form.
   if(!result.id||!result.reference||!result.voucherNumber||sent.current?.key===key)throw Error("Posting response could not be verified.");
  }
  await releasePending(books.id,key);clear();posted(result);
 }
 async function check(e){
  e.preventDefault();if(lock.current||!canPost||readPending(books.id)||sent.current||!ready)return;
  if(description.trim().length<5||description.length>250||externalReference.length>100||/[\x00-\x1f\x7f]/.test(description+externalReference))return setError("Check narration and external reference.");
  if(file&&(!file.size||file.size>5*1024*1024))return setError("Choose a non-empty PDF up to 5 MB.");
  lock.current=true;setBusy(true);setError("");setMessage("");
  try{
   const key=crypto.randomUUID();const body=new Blob([JSON.stringify({companyId:String(books.id),requestKey:key,description,externalReference,lines,...(opening?{capitalAllocations:allocations}:{})})+"\n",...(file?[file]:[])],{type:"application/octet-stream"});
   const result=await request(endpoint+"/preview","POST",undefined,body);
   if(!result.preview||!result.balanced||result.totalDebitPaise!==String(totals.debit)||result.totalCreditPaise!==String(totals.credit)||result.lines?.length!==lines.length)throw Error("Journal preview could not be verified.");
   if(opening){
    const expected=new Map(allocations.map(a=>[a.contributorId,String(journalPaise(a.amount))]));
    if(!Array.isArray(result.capitalAllocations)||result.capitalAllocations.length!==expected.size||
       result.capitalAllocations.some(a=>expected.get(a.contributorId)!==a.paise))throw Error("Owner capital preview could not be verified.");
   }
   draft.current={key,body};setPreview(result);
  }catch(e){setError(e.message);}
  finally{lock.current=false;setBusy(false);}
 }
 async function post(){
  if(lock.current||!canPost||!preview?.balanced||!draft.current||readPending(books.id)||sent.current)return;
  lock.current=true;setBusy(true);setError("");
  try{const d=draft.current;await claimPending(books.id,d.key);sent.current=d;await confirmed(d.key,await request(endpoint,"POST",undefined,d.body));}
  catch(e){setError(e.message+(sent.current?" Posting could not be confirmed. Resolve the pending request.":" No posting request sent by this attempt."));}
  finally{lock.current=false;setBusy(false);}
 }
 async function recover(action){
  if(lock.current||!pending||pending===PENDING_UNAVAILABLE||readPending(books.id)!==pending)return;
  if(action==="cancel"&&!window.confirm("Cancel only if the request has not already posted? A posted voucher will not be reversed."))return;
  lock.current=true;setBusy(true);setError("");setMessage("");
  try{
   if(action==="retry"){
    if(sent.current?.key!==pending||!books.active)throw Error("Original reviewed request unavailable. Check status or safely cancel.");
    await confirmed(pending,await request(endpoint,"POST",undefined,sent.current.body));
   }else{
    const data=await request("/company/recovery/"+action,"POST",undefined,new Blob([JSON.stringify({companyId:String(books.id),requestKey:pending})],{type:"application/json"}));
    if(data.recoveryStatus==="POSTED")await confirmed(pending,data);
    else if(data.recoveryStatus==="CANCELLED"){await releasePending(books.id,pending);clear();setMessage("Request cancelled. No new posting can use that key. Check Vouchers before re-entering.");}
    else if(action==="status"&&data.recoveryStatus==="UNKNOWN")setMessage("No journal found yet. The request may still be in progress. Do not post another entry.");
    else throw Error("Unexpected recovery result.");
   }
  }catch(e){setError(e.message+" Check Vouchers and recovery before posting again.");}
  finally{lock.current=false;setBusy(false);}
 }
 return <section className="fb-box gj-panel">
  <small>{books.name} · COMPANY BOOKS</small><h2>{opening?"Opening Balance":"General Journal Voucher"}</h2>
  {opening?<p>Enter verified balances carried into new company books, not new money movements. Upload a supporting PDF. The server uses today’s posting date. Opening balance and correction are locked once ordinary transactions exist. Allocate the owner capital credit across registered contributors using verified individual amounts.</p>:<p>Non-cash accounting adjustments only. Cash, bank, inventory, tax, owner capital and other standard control accounts use their dedicated workflows. Posting uses the current server date; backdating is disabled.</p>}
  {error&&<p role="alert" className="fc-error">{error}</p>}{message&&<p role="status">{message}</p>}
  {pending===PENDING_UNAVAILABLE?<p role="alert">Browser recovery storage unavailable. Posting blocked; do not clear recovery data.</p>:
   pending?<div className="fb-recovery"><h3>Transaction recovery</h3><p>Resolve the previous request before posting another voucher.</p><div className="fb-actions"><button type="button" disabled={busy} onClick={()=>recover("status")}>Check status</button>{sent.current?.key===pending&&books.active&&<button type="button" disabled={busy} onClick={()=>recover("retry")}>Retry exact request</button>}<button type="button" disabled={busy} onClick={()=>recover("cancel")}>Safely cancel request</button></div></div>:
   sent.current&&!busy?<p role="alert">Recovery changed in another tab. Refresh financial records before proceeding.</p>:
   opening&&!canPost?<p role="status">{books.openingBalance?.status==="POSTED"?"Opening balance already posted. Review it in Vouchers; reversal is available only before ordinary postings.":"Opening balance unavailable: company inactive or ordinary financial records already exist."}</p>:
   <>
    <form onSubmit={check}>
     <fieldset disabled={disabled}>
      <label className="fb-wide">Narration<input value={description} required minLength={5} maxLength={250} onChange={e=>setDescription(e.target.value)}/></label>
      <label>External reference (optional)<input value={externalReference} maxLength={100} onChange={e=>setExternalReference(e.target.value)}/></label>
      {capitalLine&&<div className="fb-wide gj-lines"><h3>Owner capital allocation</h3>{books.people.map(p=><label key={p.id}>{p.name} · opening capital (₹)<input value={ownerAmounts[p.id]??""} inputMode="decimal" placeholder="Blank if none" onChange={e=>setOwnerAmounts(values=>({...values,[p.id]:e.target.value}))}/></label>)}<p>Allocated {money(allocated)} / {money(capitalAmount)} · {allocationReady?"Matched":"Must match owner capital credit"}</p>{!books.people.length&&<p>Register contributors first.</p>}</div>}
      <label>Supporting PDF {opening?"(required)":"(optional)"}<input required={opening} ref={fileInput} type="file" accept="application/pdf,.pdf" onChange={e=>setFile(e.target.files?.[0]||null)}/></label>
     </fieldset>
     <div className="gj-lines">
      {lines.map((row,i)=><div className="gj-line" key={i}>
       <label>Ledger<select required disabled={disabled} value={row.code} onChange={e=>change(i,"code",e.target.value)}><option value="">Choose account</option>{choices.map(a=><option key={a.code} value={a.code} disabled={lines.some((l,j)=>j!==i&&l.code===a.code)}>{a.code} · {a.name}</option>)}</select></label>
       <label>Side<select disabled={disabled} value={row.side} onChange={e=>change(i,"side",e.target.value)}><option value="DEBIT">Debit</option><option value="CREDIT">Credit</option></select></label>
       <label>Amount (₹)<input required inputMode="decimal" disabled={disabled} value={row.amount} onChange={e=>change(i,"amount",e.target.value)} placeholder="0.00"/></label>
       <button type="button" disabled={disabled||lines.length<=2} onClick={()=>setLines(rows=>rows.filter((_,j)=>j!==i))} aria-label={`Remove line ${i+1}`}>Remove</button>
      </div>)}
     </div>
     <button type="button" disabled={disabled||lines.length>=MAX_JOURNAL_LINES} onClick={()=>setLines(rows=>[...rows,{code:"",side:"DEBIT",amount:""}])}>+ Add line</button>
     <div className="gj-totals"><div>Debit <strong>{money(totals.debit)}</strong></div><div>Credit <strong>{money(totals.credit)}</strong></div><div>Difference <strong>{money(totals.difference)}</strong></div><div className={totals.balanced?"fc-balanced":"fc-error"}>{totals.balanced?"Balanced":"Check accounts and amounts"}</div></div>
     {!preview&&<button className="fb-primary" type="submit" disabled={disabled||!ready}>{busy?"Validating…":"Preview journal"}</button>}
    </form>
    {preview&&<div className="fb-review"><h3>Review before posting</h3><p>Verified debit and credit: {money(preview.totalDebitPaise)}. Profit / loss impact: {money(preview.profitImpactPaise)}.</p>
     <div className="st-scroll"><table><thead><tr><th>Ledger</th><th>Debit</th><th>Credit</th></tr></thead><tbody>{preview.lines.map(l=><tr key={l.code}><td>{l.code} · {l.name}</td><td>{money(l.debitPaise)}</td><td>{money(l.creditPaise)}</td></tr>)}</tbody></table></div>
     {opening&&preview.capitalAllocations?.length>0&&<div><h3>Verified owner allocations</h3>{preview.capitalAllocations.map(a=><p key={a.contributorId}>{books.people.find(p=>p.id===a.contributorId)?.name||a.contributorId} · {money(a.paise)}</p>)}</div>}
     <p>{opening?"Confirm these are verified opening balances, not income or expense. After ordinary activity starts, the opening voucher cannot be reversed.":"Posting creates an immutable journal."} Voucher number is generated only on successful posting.</p>
     <div className="fb-actions"><button type="button" disabled={busy} onClick={()=>{draft.current=null;setPreview(null);}}>Edit draft</button><button type="button" className="fb-primary" disabled={busy||!canPost} onClick={post}>{busy?"Posting…":"Confirm and post journal"}</button></div>
    </div>}
   </>}
  {!books.active&&<p>Posting requires an approved active company.</p>}
  {!choices.length&&<p>No eligible ledger accounts. Initialize the chart or create permitted company ledgers.</p>}
 </section>;
}
