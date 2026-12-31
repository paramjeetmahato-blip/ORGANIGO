import {useRef,useState} from "react";
const groups={REVENUE:[["OTHER_INCOME","Other income"],["OPERATING_REVENUE","Operating revenue"]],EXPENSE:[["OPERATING_EXPENSE","Operating expenses"],["OTHER_EXPENSE","Other expenses"]]};
export default function CustomLedgerForm({books,accounts,request,onCreated}){
 const [name,setName]=useState("");
 const [type,setType]=useState("REVENUE");
 const [group,setGroup]=useState("OTHER_INCOME");
 const [error,setError]=useState("");
 const [busy,setBusy]=useState(false);
 const lock=useRef(false);
 const exists=accounts.some(a=>a.name.trim().toLowerCase()==="other income");
 async function create(values){
  if(lock.current||!books.active)return;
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
  <p>New income and expense accounts start at zero. No financial entry is posted.</p>
  {!exists&&<button type="button" className="st-btn" disabled={busy||!books.active} onClick={()=>create({name:"Other Income",type:"REVENUE",group:"OTHER_INCOME"})}>Add Other Income ledger</button>}
  <form className="fb-entry" onSubmit={e=>{e.preventDefault();create({name,type,group});}}>
   <fieldset disabled={busy||!books.active}>
   <label>Ledger name<input required minLength={3} maxLength={80} value={name} onChange={e=>setName(e.target.value)}/></label>
   <label>Classification<select value={type} onChange={e=>{setType(e.target.value);setGroup(groups[e.target.value][0][0]);}}><option value="REVENUE">Revenue</option><option value="EXPENSE">Expense</option></select></label>
   <label>Account group<select value={group} onChange={e=>setGroup(e.target.value)}>{groups[type].map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
   </fieldset>
   <button type="submit" className="st-btn" disabled={busy||!books.active}>{busy?"Creating…":"Create ledger"}</button>
  </form>
  {!books.active&&<p>Company is inactive. Ledger creation is disabled.</p>}
  {error&&<p role="alert" className="fc-error">{error}</p>}
 </div>;
}
