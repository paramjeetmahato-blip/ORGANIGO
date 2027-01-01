import {useRef,useState} from "react";
const human=value=>String(value).toLowerCase().replaceAll("_"," ").replace(/^./,c=>c.toUpperCase());
export default function CustomLedgerForm({books,accounts,groups,request,onCreated}){
 const [name,setName]=useState("");
 const [type,setType]=useState("REVENUE");
 const [group,setGroup]=useState("OTHER_INCOME");
 const [error,setError]=useState("");
 const [busy,setBusy]=useState(false);
 const lock=useRef(false);
 const exists=accounts.some(a=>a.name.trim().toLowerCase()==="other income");
 const available=!!groups?.[type]?.includes(group);
 async function create(values){
  if(lock.current||!books.active||!groups?.[values.type]?.includes(values.group))return;
  lock.current=true;setBusy(true);setError("");
  try{
   const result=await request("/company/ledgers","POST",undefined,new Blob([JSON.stringify({companyId:String(books.id),...values})],{type:"application/json"}));
   if(!result.account||String(result.account.companyId)!==String(books.id))throw Error("Ledger response mismatch. Refresh accounts.");
   onCreated(result.account);
  }catch(e){setError(e.message);}
  finally{lock.current=false;setBusy(false);}
 }
 return <div className="fb-box">
  <h3>Create company ledger</h3>
  <p>New accounts start at zero. Creating a ledger does not post a financial entry.</p>
  {!exists&&groups?.REVENUE?.includes("OTHER_INCOME")&&<button type="button" className="st-btn" disabled={busy||!books.active} onClick={()=>create({name:"Other Income",type:"REVENUE",group:"OTHER_INCOME"})}>Add Other Income ledger</button>}
  <form className="fb-entry" onSubmit={e=>{e.preventDefault();create({name,type,group});}}>
   <fieldset disabled={busy||!books.active||!groups}>
   <label>Ledger name<input required minLength={3} maxLength={80} value={name} onChange={e=>setName(e.target.value)}/></label>
   <label>Classification<select value={type} onChange={e=>{setType(e.target.value);setGroup(groups[e.target.value][0]);}}>{Object.keys(groups||{}).map(id=><option key={id} value={id}>{human(id)}</option>)}</select></label>
   <label>Account group<select value={group} onChange={e=>setGroup(e.target.value)}>{(groups?.[type]||[]).map(id=><option key={id} value={id}>{human(id)}</option>)}</select></label>
   </fieldset>
   {["ASSET","LIABILITY","EQUITY"].includes(type)&&<p>Available for future journal and opening-balance workflows; not a manual income/expense category.</p>}
   <button type="submit" className="st-btn" disabled={busy||!books.active||!available}>{busy?"Creating…":"Create ledger"}</button>
  </form>
  {!books.active&&<p>Company is inactive. Ledger creation is disabled.</p>}
  {!groups&&<p role="alert">Ledger classifications unavailable. Refresh after the backend update.</p>}
  {error&&<p role="alert" className="fc-error">{error}</p>}
 </div>;
}
