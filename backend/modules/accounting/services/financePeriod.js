"use strict";
const fail=(message,clientStatus=400)=>{throw Object.assign(Error(message),{clientStatus});};
function validDay(value){
 return typeof value==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&value>="1900-01-01"&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
}
function istDay(now){
 if(!(now instanceof Date)||!Number.isFinite(now.getTime()))fail("Invalid posting date.",503);
 return new Date(now.getTime()+330*60000).toISOString().slice(0,10);
}
function state(raw){
 if(raw===undefined)return {version:0,lockedThrough:null};
 if(!raw||!Number.isSafeInteger(raw.version)||raw.version<1||!(raw.lockedThrough===null||validDay(raw.lockedThrough)))fail("Period control unavailable.",503);
 return {version:raw.version,lockedThrough:raw.lockedThrough};
}
function assertOpen(raw,date){
 const current=state(raw);
 if(current.lockedThrough&&istDay(date)<=current.lockedThrough)fail("Accounting period is locked through "+current.lockedThrough+". No new voucher was posted.",409);
}
function change(raw,input,companyId,now){
 const keys=["companyId","action","lockedThrough","expectedVersion","expectedLockedThrough","reason"];
 if(!input||Array.isArray(input)||typeof input!=="object"||Object.keys(input).length!==keys.length||keys.some(k=>!Object.hasOwn(input,k))||typeof input.companyId!=="string"||!/^[a-f0-9]{24}$/.test(input.companyId)||input.companyId!==String(companyId)||!Number.isSafeInteger(input.expectedVersion)||typeof input.reason!=="string"||input.reason.trim().length<5||input.reason.length>250||/[\x00-\x1f\x7f]/.test(input.reason))fail("Invalid period control request.");
 const current=state(raw);
 if(input.expectedVersion!==current.version||input.expectedLockedThrough!==current.lockedThrough)fail("Period changed. Refresh before making another change.",409);
 if(input.action==="LOCK"){
  if(!validDay(input.lockedThrough)||input.lockedThrough>istDay(now)||(current.lockedThrough&&input.lockedThrough<=current.lockedThrough))fail("Choose a date after the existing lock and no later than today (IST).");
 }else if(input.action==="REOPEN"){
  if(input.lockedThrough!==null||!current.lockedThrough)fail("No locked period to reopen.");
 }else fail("Invalid period action.");
 if(current.version===Number.MAX_SAFE_INTEGER)fail("Period control version unavailable.",503);
 return {previous:current,next:{version:current.version+1,lockedThrough:input.lockedThrough},reason:input.reason.trim(),event:input.action==="LOCK"?"PERIOD_LOCKED":"PERIOD_REOPENED"};
}
module.exports={istDay,validDay,state,assertOpen,change};
