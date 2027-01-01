"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const crypto=require("node:crypto");
const opening=require("../services/openingBalance");
const general=require("../services/generalJournal");
const chart=require("../config/chartOfAccounts");
const companyId="123456789012345678901234";
const person="123456789012345678901235";
const meta={companyId,requestKey:crypto.randomUUID(),contributorId:person,description:"Verified opening balances",externalReference:"OPEN-1",lines:[{code:"1010",side:"DEBIT",amount:"100"},{code:"3000",side:"CREDIT",amount:"100"}]};
const raw=(m=meta,pdf="%PDF-1.4\nproof\n%%EOF")=>Buffer.from(JSON.stringify(m)+"\n"+pdf);
test("Opening parser requires proof and contributor, forbids dates and extra fields",()=>{
 const r=opening.parse(raw());assert.equal(r.source,"OPENING_BALANCE");assert.equal(r.contributorId,person);assert.equal(r.lines[0].debitPaise,10000);
 assert.throws(()=>opening.parse(raw(meta,"")));
 for(const patch of [{contributorId:""},{contributorId:"bad"},{postingDate:"2026-04-01"},{source:"GENERAL_JOURNAL"},{lines:[{...meta.lines[0],side:"CREDIT"},{...meta.lines[1],side:"DEBIT"}]}])assert.throws(()=>opening.parse(raw({...meta,...patch})));
 const other={...meta,contributorId:"",lines:[meta.lines[0],{...meta.lines[1],code:"3010"}]};
 assert.equal(opening.parse(raw(other)).contributorId,"");
 assert.throws(()=>opening.parse(raw({...other,contributorId:person})));
 const {contributorId,...generic}=other;
 assert.notEqual(general.parse(raw(generic)).requestFingerprint,opening.parse(raw(other)).requestFingerprint);
});
test("Opening allows verified cash, equity and scoped balance-sheet accounts only",()=>{
 const a=(code,type,extra={})=>({code,type,isActive:true,...extra});
 const debit={debitPaise:1,creditPaise:0},credit={debitPaise:0,creditPaise:1};
 assert.ok(opening.permittedLine(a("1010","ASSET"),debit,companyId,chart));
 assert.equal(opening.permittedLine(a("1010","ASSET"),credit,companyId,chart),false);
 assert.ok(opening.permittedLine(a("3010","EQUITY"),debit,companyId,chart));
 assert.ok(opening.permittedLine(a("3000","EQUITY"),credit,companyId,chart));
 for(const code of ["1030","1100","1200","2000","2100","4000","5110"]){
  const [c,,type]=chart.find(row=>row[0]===code);assert.equal(opening.permittedAccount(a(c,type),companyId,chart),false);
 }
 const custom=a("90000001","ASSET",{companyId,group:"FIXED_ASSET"});
 assert.ok(opening.permittedAccount(custom,companyId,chart));
 assert.equal(opening.permittedAccount({...custom,companyId:person},companyId,chart),false);
 assert.equal(opening.permittedAccount({...custom,type:"EQUITY",group:"OWNER_CAPITAL"},companyId,chart),false);
});
test("Opening lifecycle permits one active opening and only pre-activity corrections",()=>{
 const o={_id:"a",source:"OPENING_BALANCE",requestKey:crypto.randomUUID(),voucherType:"JRN",hasProof:true};
 const r={_id:"b",source:"REVERSAL",reversalOf:"a"};
 assert.equal(opening.classify([]).status,"AVAILABLE");
 assert.deepEqual(opening.classify([o]),{status:"POSTED",journalId:"a"});
 assert.equal(opening.classify([o,r]).status,"AVAILABLE");
 for(const rows of [[{...o,requestKey:undefined}],[o,{...o,_id:"c"}],[o,{source:"EXPENSE"}],[r],[o,r,{...r,_id:"d"}]])assert.equal(opening.classify(rows).status,"LOCKED");
});
test("Multi-owner allocation checks exact capital sum, identity and canonical retry",()=>{
 const {contributorId,...base}=meta;
 const second="123456789012345678901236";
 const allocations=[{contributorId:person,amount:"60"},{contributorId:second,amount:"40"}];
 const entry={...base,capitalAllocations:allocations};
 const parsed=opening.parse(raw(entry));
 assert.deepEqual(parsed.capitalAllocations.map(x=>x.paise),[6000,4000]);
 assert.equal(parsed.requestFingerprint,opening.parse(raw({...entry,capitalAllocations:[...allocations].reverse()})).requestFingerprint);
 for(const bad of [[],[{contributorId:person,amount:"99"}],[{contributorId:person,amount:"60"},{contributorId:person,amount:"40"}],[{contributorId:person,amount:100}],[{contributorId:person,amount:"100.001"}]])assert.throws(()=>opening.parse(raw({...entry,capitalAllocations:bad})));
 assert.throws(()=>opening.parse(raw({...entry,contributorId:person})));
});
test("Multi-owner journal schema verifies immutable allocation and reversal totals",async()=>{
 const mongoose=require("mongoose"),Journal=require("../models/FinanceJournal");
 const asset=new mongoose.Types.ObjectId(),equity=new mongoose.Types.ObjectId();
 const data={companyId,source:"OPENING_BALANCE",reference:"OPEN-MULTI",description:"Verified multiple owners",postingDate:new Date(),postedBy:new mongoose.Types.ObjectId(),requestKey:crypto.randomUUID(),requestFingerprint:"b".repeat(64),voucherType:"JRN",financialYear:"2026-27",voucherSequence:1,voucherNumber:"JRN/2026-27/000001",hasProof:true,capitalAccountId:equity,capitalAllocations:[{contributorId:person,paise:6000},{contributorId:"123456789012345678901236",paise:4000}],lines:[{accountId:asset,debitPaise:10000,creditPaise:0},{accountId:equity,debitPaise:0,creditPaise:10000}]};
 await new Journal(data).validate();
 for(const patch of [{contributorId:person},{capitalAccountId:asset},{capitalAllocations:[{contributorId:person,paise:9999}]},{capitalAllocations:[{contributorId:person,paise:6000},{contributorId:person,paise:4000}]}])await assert.rejects(new Journal({...data,...patch}).validate());
 const reversal={...data,source:"REVERSAL",reversalOf:new mongoose.Types.ObjectId(),requestKey:undefined,requestFingerprint:undefined,hasProof:undefined,voucherType:"REV",voucherNumber:"REV/2026-27/000001",lines:data.lines.map(l=>({accountId:l.accountId,debitPaise:l.creditPaise,creditPaise:l.debitPaise}))};
 await new Journal(reversal).validate();
});
