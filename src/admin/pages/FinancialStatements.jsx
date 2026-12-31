import {useEffect,useRef,useState} from "react";
import {sections,titles,downloadCSV,pdf,decimal} from "../features/finance/utils/statementExport.js";
import "../../styles/admin/FinancialBooks.css";
import {printTables} from "../features/finance/utils/financialPrint.js";

const today=()=>new Date(Date.now()+330*60000).toISOString().slice(0,10);
const currentFY=()=>Number(today().slice(0,4))-(Number(today().slice(5,7))<4?1:0);
const range=y=>({from:y+"-04-01",to:y===currentFY()?today():(y+1)+"-03-31"});
export default function FinancialStatements({books,request,money,revision}){
 const [kind,setKind]=useState("balanceSheet");
 const [dates,setDates]=useState(()=>range(currentFY()));
 const [applied,setApplied]=useState(()=>range(currentFY()));
 const [state,setState]=useState(null);
 const [error,setError]=useState("");
 const [busy,setBusy]=useState(false);
 const path="/statements?"+new URLSearchParams(applied);
 const key=JSON.stringify([books.id,path,revision]);
 const current=useRef(null);
 useEffect(()=>{current.current=key+kind;return()=>{current.current=null;};},[key,kind]);
 useEffect(()=>{
  const c=new AbortController();setState(null);setError("");
  request(path,"GET",AbortSignal.any([c.signal,AbortSignal.timeout(60000)])).then(r=>{
   if(c.signal.aborted)return;
   if(r.companyId!==String(books.id)||r.period.from!==applied.from||r.period.to!==applied.to)throw Error("Report identity mismatch.");
   setState({key,report:r});
  }).catch(e=>{if(!c.signal.aborted)setError(e.message);});
  return()=>c.abort();
 },[key,path,request,books.id,applied.from,applied.to]);
 const report=state?.key===key?state.report:null;
 async function exportPDF(print){
  if(!report||busy)return;
  const popup=print?window.open("","_blank"):null;
  if(print&&!popup){setError("Allow popups to print.");return;}
  if(popup){popup.opener=null;popup.document.body.textContent="Preparing report…";}
  const exportKey=key+kind;
  setBusy(true);setError("");
  try{
   if(popup){
    printTables(popup,{title:titles[kind],company:report.companyName,notes:[applied.from+" to "+applied.to+" (IST)","Posted journals only · Unaudited · INR"],tables:sections(report,kind).map(s=>({title:s.title,headers:["Particulars","Amount (INR)"],rows:s.rows.map(([n,v])=>[n,decimal(v)])}))});
   }else {const doc=await pdf(report,kind);if(current.current!==exportKey)return;doc.save(kind+"-"+applied.from+"-to-"+applied.to+".pdf");}
  }catch(e){popup?.close();setError(e.message);}
  finally{setBusy(false);}
 }
 return <section className="st-panel financial-books">
  <h2>Financial statements</h2>
  <p>Posted journals only. Unaudited. Orders, inventory costing, GST and bank feeds are not automatically synchronized.</p>
  <div className="fc-tabs">{Object.entries(titles).map(([id,title])=><button key={id} aria-pressed={kind===id} onClick={()=>setKind(id)}>{title}</button>)}</div>
  <form onSubmit={e=>{e.preventDefault();setApplied({...dates});}}>
   <div className="fc-tabs">
    <label>Financial year <select value="" onChange={e=>{if(e.target.value){const d=range(Number(e.target.value));setDates(d);setApplied(d);}}}><option value="">Select year</option>{Array.from({length:10},(_,i)=>currentFY()-i).map(y=><option key={y} value={y}>{y}–{y+1}</option>)}</select></label>
    <label>From <input type="date" required value={dates.from} max={today()} onChange={e=>setDates({...dates,from:e.target.value})}/></label>
    <label>To / as of <input type="date" required value={dates.to} max={today()} onChange={e=>setDates({...dates,to:e.target.value})}/></label>
    <button className="st-btn" type="submit">Apply dates</button>
   </div>
  </form>
  {error&&<p role="alert" className="fc-error">{error}</p>}
  {!report&&!error&&<p role="status">Loading statement…</p>}
  {report&&<>
   <p>{report.companyName} · {kind==="balanceSheet"?"As of "+report.period.to:report.period.from+" to "+report.period.to} · IST</p>
   {kind==="balanceSheet"&&<p>Current FY starts {report.period.financialYearStart}. Posted equity already includes any retained earnings actually recorded.</p>}
   {kind==="profitLoss"&&<p>Revenue less recorded COGS is provisional; missing inventory costs or unposted activity are not assumed to be zero in the business.</p>}
   {kind==="cashFlow"&&<p>Cash and bank combined. Transfers are excluded. Unclassified cash movements: {report.cashFlow.unclassifiedCount}. Investing amounts are not inferred.</p>}
   <div className="fbooks-export-buttons"><button disabled={busy} onClick={()=>exportPDF(false)}>Download PDF</button><button disabled={busy} onClick={()=>downloadCSV(report,kind,kind+"-"+applied.from+"-to-"+applied.to)}>Export CSV</button><button disabled={busy} onClick={()=>exportPDF(true)}>Print Report</button></div>
   {sections(report,kind).map(section=><div key={section.title} className="st-scroll"><table><thead><tr><th>{section.title}</th><th>Amount (INR)</th></tr></thead><tbody>{section.rows.map(([label,value],i)=><tr key={i}><td>{label}</td><td>{money(value)}</td></tr>)}</tbody></table></div>)}
  </>}
 </section>;
}
