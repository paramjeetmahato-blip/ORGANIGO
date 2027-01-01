"use strict";
const general=require("./generalJournal");
const {groups}=require("./financeLedgers");
const SOURCE="OPENING_BALANCE";
const fail=(message,status=400)=>{throw Object.assign(Error(message),{clientStatus:status});};
function parse(bytes){
 const data=general.parse(bytes,true);
 const capital=data.lines.find(l=>l.code==="3000");
 if(data.capitalAllocations!==undefined){
  const allocated=data.capitalAllocations.reduce((n,a)=>n+BigInt(a.paise),0n);
  if((capital&&!capital.creditPaise)||allocated!==BigInt(capital?.creditPaise||0))fail("Owner allocations must exactly equal the owner capital credit.");
 }else if(!!capital!==!!data.contributorId||capital&&!capital.creditPaise)fail("Select one registered contributor for a credit to owner capital only.");
 return data;
}
function permittedAccount(a,companyId,chart){
 if(!companyId||!a?.isActive)return false;
 if(a.companyId!==undefined){
  return String(a.companyId)===String(companyId)&&/^9\d{7}$/.test(a.code)&&
   ((["ASSET","LIABILITY"].includes(a.type)&&groups[a.type]?.includes(a.group))||
    (a.type==="EQUITY"&&a.group==="OTHER_EQUITY"));
 }
 return chart.some(([code,,type])=>a.code===code&&a.type===type&&["1000","1010","3000","3010"].includes(code));
}
function permittedLine(account,line,companyId,chart){
 if(!permittedAccount(account,companyId,chart))return false;
 if(account.code==="3010")return true; // accumulated profit or deficit
 return account.type==="ASSET"?line.debitPaise>0:line.creditPaise>0;
}
// Opening and its correction are permitted only before ordinary company activity.
// Fail closed on legacy/unidentified openings, malformed chain, or excessive history.
function classify(rows){
 if(rows.length>100)return {status:"LOCKED",journalId:null};
 const opens=new Map(),reversed=new Set();
 for(const row of rows){
  if(row.source===SOURCE&&row.requestKey&&row.voucherType==="JRN"&&row.hasProof===true&&!row.reversalOf)opens.set(String(row._id),row);
  else if(row.source!=="REVERSAL"||!row.reversalOf)return {status:"LOCKED",journalId:null};
 }
 for(const row of rows.filter(x=>x.source==="REVERSAL")){
  const id=String(row.reversalOf);
  if(!opens.has(id)||reversed.has(id))return {status:"LOCKED",journalId:null};
  reversed.add(id);
 }
 const active=[...opens.keys()].filter(id=>!reversed.has(id));
 if(active.length>1)return {status:"LOCKED",journalId:null};
 return active.length===1?{status:"POSTED",journalId:active[0]}:
  {status:rows.length>=100?"LOCKED":"AVAILABLE",journalId:null};
}
async function status(Journal,companyId,session){
 const ordinary=await Journal.exists({companyId,source:{$nin:[SOURCE,"REVERSAL"]}}).session(session);
 if(ordinary)return {status:"LOCKED",journalId:null};
 const rows=await Journal.find({companyId}).select("_id source requestKey voucherType hasProof reversalOf").limit(101).session(session).lean();
 return classify(rows);
}
module.exports={SOURCE,parse,permittedAccount,permittedLine,classify,status};
