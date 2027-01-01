"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const crypto=require("node:crypto");
const mongoose=require("mongoose");
const {parse,permittedAccount}=require("../services/generalJournal");
const Journal=require("../models/FinanceJournal");
const chart=require("../config/chartOfAccounts");
const companyId="123456789012345678901234";
const meta={companyId,requestKey:crypto.randomUUID(),description:"Adjust received equipment",externalReference:"INV-1",lines:[
 {code:"5110",side:"DEBIT",amount:"2.25"},{code:"90000001",side:"DEBIT",amount:"3.75"},{code:"90000002",side:"CREDIT",amount:"6.00"}
]};
const raw=(data=meta,pdf="")=>Buffer.from(JSON.stringify(data)+"\n"+pdf);
test("General journal parses exact paise, fingerprints proof and canonical amounts",()=>{
 const r=parse(raw());
 assert.equal(r.source,"GENERAL_JOURNAL");
 assert.deepEqual(r.lines.map(l=>[l.debitPaise,l.creditPaise]),[[225,0],[375,0],[0,600]]);
 assert.match(r.reference,/^TXN-/);
 assert.equal(parse(raw({...meta,lines:meta.lines.map((l,i)=>i===2?{...l,amount:"6"}:l)})).requestFingerprint,r.requestFingerprint);
 assert.notEqual(parse(raw(meta,"%PDF-1.4\nproof\n%%EOF")).requestFingerprint,r.requestFingerprint);
});
test("General journal rejects invalid balance, duplicate lines, injections, malformed amounts and proof",()=>{
 for(const extra of [{postingDate:"2026-04-01"},{source:"CAPITAL_IN"},{companyId:"bad"},{requestKey:"bad"},{description:""},{lines:[]},{lines:Array(21).fill(meta.lines[0])}]){
   assert.throws(()=>parse(raw({...meta,...extra})));
 }
 for(const patch of [{amount:"2.251"},{amount:"-2.25"},{amount:"0"},{amount:2.25},{amount:"1e3"},{code:"90000002"},{side:"BOTH"},{amount:"3.25"},{accountId:companyId}]){
  assert.throws(()=>parse(raw({...meta,lines:[{...meta.lines[0],...patch},...meta.lines.slice(1)]})));
 }
 assert.throws(()=>parse(raw(meta,"bad")));
 assert.throws(()=>parse(Buffer.from("bad")));
 assert.throws(()=>parse(Buffer.alloc(8194,65)));
});
test("Company scope and protected account eligibility",()=>{
 const account=(code,type,extra={})=>({code,type,isActive:true,...extra});
 assert.ok(permittedAccount(account("5110","EXPENSE"),companyId,chart));
 assert.ok(permittedAccount(account("4000","REVENUE"),companyId,chart));
 for(const [code,,type] of chart.filter(([c])=>["1000","1010","1100","2100","2000","3000","4190","5000","5010"].includes(c))){
  assert.equal(permittedAccount(account(code,type),companyId,chart),false,code);
 }
 const a=account("90000001","ASSET",{companyId,group:"FIXED_ASSET"});
 assert.ok(permittedAccount(a,companyId,chart));
 for(const extra of [{companyId:"000000000000000000000000"},{isActive:false},{type:"EQUITY",group:"OTHER_EQUITY"},{group:"OWNER_CAPITAL"},{companyId:null}]){
  assert.equal(permittedAccount({...a,...extra},companyId,chart),false);
 }
 assert.equal(permittedAccount(a,null,chart),false);
});
test("General journal model enforces immutable voucher identity and distinct accounts",async()=>{
 const id=()=>new mongoose.Types.ObjectId();
 const d={companyId,reference:"TXN-TEST",source:"GENERAL_JOURNAL",description:meta.description,postingDate:new Date(),postedBy:id(),requestKey:meta.requestKey,requestFingerprint:"a".repeat(64),voucherType:"JRN",financialYear:"2026-27",voucherSequence:1,voucherNumber:"JRN/2026-27/000001",lines:[{accountId:id(),debitPaise:600,creditPaise:0},{accountId:id(),debitPaise:0,creditPaise:600}]};
 await new Journal(d).validate();
 for(const patch of [{requestKey:undefined,requestFingerprint:undefined},{voucherType:"PAY",voucherNumber:"PAY/2026-27/000001"},{contributorId:id()},{lines:[d.lines[0],{...d.lines[1],accountId:d.lines[0].accountId}]}]){
  await assert.rejects(new Journal({...d,...patch}).validate());
 }
});
