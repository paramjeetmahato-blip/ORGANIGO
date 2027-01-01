"use strict";
const {generateReference,validateRequestKey,requestFingerprint}=require("./financeReference");
const {groups}=require("./financeLedgers");
const MAX_PDF=5*1024*1024;
const MAX_HEADER=8192;
const MAX_LINES=20;
const SOURCE="GENERAL_JOURNAL";
const invalid=(message,status=400)=>{throw Object.assign(Error(message),{clientStatus:status});};
function exact(input,keys){return !!input&&typeof input==="object"&&!Array.isArray(input)&&Object.keys(input).sort().join(",")===keys;}
function text(value,min,max){
 if(typeof value!=="string"||value.length>max||value.trim().length<min||/[\x00-\x1f\x7f]/.test(value))invalid("Invalid journal narration or external reference.");
 return value.trim();
}
function amount(value){
 if(typeof value!=="string"||!/^\d{1,11}(\.\d{1,2})?$/.test(value))invalid("Enter a positive rupee amount with up to two decimals.");
 const [whole,frac=""]=value.split(".");const paise=Number(whole+frac.padEnd(2,"0"));
 if(!Number.isSafeInteger(paise)||paise<=0)invalid("Invalid journal amount.");return paise;
}
function parse(bytes, opening=false){
 if(!Buffer.isBuffer(bytes))invalid("Invalid journal body.");
 const end=bytes.indexOf(10);if(end<1||end>MAX_HEADER)invalid("Invalid journal header size.");
 let meta;try{meta=JSON.parse(bytes.subarray(0,end).toString("utf8"));}catch{invalid("Invalid journal metadata.");}
 const allocationMode=opening&&meta&&Object.hasOwn(meta,"capitalAllocations");
 if(!exact(meta,opening?(allocationMode?"capitalAllocations,companyId,description,externalReference,lines,requestKey":"companyId,contributorId,description,externalReference,lines,requestKey"):"companyId,description,externalReference,lines,requestKey")||typeof meta.companyId!=="string"||!/^[a-f0-9]{24}$/.test(meta.companyId)||!validateRequestKey(meta.requestKey)||!Array.isArray(meta.lines)||meta.lines.length<2||meta.lines.length>MAX_LINES)invalid("Invalid journal fields or line count.");
 if(opening&&!allocationMode&&(typeof meta.contributorId!=="string"||!(/^[a-f0-9]{24}$/.test(meta.contributorId)||meta.contributorId==="")))invalid("Invalid opening contributor.");
 let capitalAllocations;
 if(allocationMode){
  if(!Array.isArray(meta.capitalAllocations)||meta.capitalAllocations.length>100)invalid("Invalid opening capital allocation count.");
  const seenOwners=new Set();
  capitalAllocations=meta.capitalAllocations.map(a=>{
   if(!exact(a,"amount,contributorId")||typeof a.contributorId!=="string"||!/^[a-f0-9]{24}$/.test(a.contributorId)||seenOwners.has(a.contributorId))invalid("Invalid or duplicate opening contributor.");
   seenOwners.add(a.contributorId);return {contributorId:a.contributorId,paise:amount(a.amount)};
  }).sort((a,b)=>a.contributorId.localeCompare(b.contributorId));
 }
 const description=text(meta.description,5,250),externalReference=text(meta.externalReference,0,100);
 const seen=new Set();let debit=0,credit=0;
 const lines=meta.lines.map(l=>{
  if(!exact(l,"amount,code,side")||typeof l.code!=="string"||!/^(?:\d{4}|9\d{7})$/.test(l.code)||!["DEBIT","CREDIT"].includes(l.side)||seen.has(l.code))invalid("Choose distinct valid accounts and debit or credit for each line.");
  seen.add(l.code);const paise=amount(l.amount);
  if(l.side==="DEBIT")debit+=paise;else credit+=paise;
  return {code:l.code,debitPaise:l.side==="DEBIT"?paise:0,creditPaise:l.side==="CREDIT"?paise:0};
 });
 if(!Number.isSafeInteger(debit)||!Number.isSafeInteger(credit)||debit!==credit||debit<=0)invalid("Journal debit and credit totals must match and be positive.");
 const pdf=bytes.subarray(end+1);
 if(opening&&!pdf.length)invalid("Verified opening balance PDF is required.");
 if(pdf.length>MAX_PDF)invalid("Maximum PDF size is 5 MB.",413);
 if(pdf.length&&(!/^%PDF-[12]\.\d/.test(pdf.subarray(0,8).toString("latin1"))||!pdf.subarray(-1024).toString("latin1").trimEnd().endsWith("%%EOF")))invalid("Choose a PDF proof.");
 const data={companyId:meta.companyId,source:opening?"OPENING_BALANCE":SOURCE,description,externalReference,lines,...(opening?(allocationMode?{capitalAllocations}:{contributorId:meta.contributorId}): {})};
 return {...data,externalReference:externalReference||undefined,requestKey:meta.requestKey.toLowerCase(),reference:generateReference(meta.companyId),requestFingerprint:requestFingerprint(data,pdf),pdf};
}
// Non-cash adjustments only. Standard cash, bank, inventory, tax, payables,
// capital and retained earnings remain controlled by dedicated workflows.
function permittedAccount(a,companyId,chart){
 if(!companyId||!a?.isActive)return false;
 if(a.companyId!==undefined&&a.companyId!==null){
  return String(a.companyId)===String(companyId)&&/^9\d{7}$/.test(a.code)&&
    ["ASSET","LIABILITY","REVENUE","EXPENSE"].includes(a.type)&&groups[a.type]?.includes(a.group);
 }
 if(a.companyId!==undefined)return false;
 return chart.some(([code,,type])=>code===a.code&&type===a.type&&
   ((type==="EXPENSE"&&code.startsWith("51"))||(type==="REVENUE"&&code!=="4190")));
}
module.exports={SOURCE,MAX_HEADER,MAX_PDF,MAX_LINES,parse,permittedAccount};
