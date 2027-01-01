"use strict";
const groups=require("../config/ledgerGroups");
const customCode=/^9[0-9]{7}$/;
function scope(companyId){
 return companyId ? {$or:[{companyId:{$exists:false}},{companyId}]} : {companyId:{$exists:false}};
}
function validateLedger(input){
 if(!input || typeof input!=="object" || Array.isArray(input) ||
    Object.keys(input).sort().join(",")!=="companyId,group,name,type" ||
    !Object.values(input).every(v=>typeof v==="string") ||
    !/^[a-f0-9]{24}$/.test(input.companyId) ||
    !Object.hasOwn(groups,input.type) || !groups[input.type].includes(input.group))
   throw Error("Invalid ledger fields or classification.");
 const name=input.name.normalize("NFKC").trim().replace(/ +/g," ");
 if(name.length<3 || name.length>80 || !/^[\p{L}\p{N}][\p{L}\p{N} .&()\/-]*$/u.test(name))
   throw Error("Enter a ledger name of 3–80 characters.");
 return {name,nameKey:name.toLowerCase(),type:input.type,group:input.group};
}
function validateStatus(input){
 if(!input || typeof input!=="object" || Array.isArray(input) ||
    Object.keys(input).sort().join(",")!=="companyId,expectedVersion,isActive,ledgerId,reason" ||
    typeof input.companyId!=="string" || !/^[a-f0-9]{24}$/.test(input.companyId) ||
    typeof input.ledgerId!=="string" || !/^[a-f0-9]{24}$/.test(input.ledgerId) ||
    typeof input.isActive!=="boolean" || !Number.isSafeInteger(input.expectedVersion) ||
    input.expectedVersion<0 || input.expectedVersion>=Number.MAX_SAFE_INTEGER ||
    typeof input.reason!=="string" || input.reason.length>250 ||
    input.reason.trim().length<5 || /[\x00-\x1f\x7f]/.test(input.reason))
   throw Error("Invalid ledger status request. Enter a reason of 5–250 characters.");
 return {...input,reason:input.reason.trim()};
}
function permittedCategory(source,code,chart){
 if(customCode.test(code))return ["EXPENSE","MANUAL_INCOME"].includes(source);
 return chart.some(([c,,type])=> c===code && (source==="EXPENSE"?type==="EXPENSE"&&code.startsWith("51"):source==="MANUAL_INCOME"&&type==="REVENUE"&&code!=="4190"));
}
function permittedAccount(account,companyId,chart,expectedType){
 if(!account?.isActive)return false;
 if(account.companyId!==undefined && account.companyId!==null)
   return String(account.companyId)===String(companyId)&&customCode.test(account.code)&&
     expectedType===account.type && Object.hasOwn(groups,account.type)&&groups[account.type].includes(account.group);
 return account.companyId===undefined && chart.some(([c,,type])=>c===account.code&&type===account.type) && (!expectedType||account.type===expectedType);
}
module.exports={groups,scope,validateLedger,validateStatus,permittedCategory,permittedAccount};
