const test=require("node:test"),assert=require("node:assert/strict");
const {parseQuery,mapTotals,statements,cashFlows}=require("../services/financeStatements");
const accounts=[["cash","1000","ASSET"],["bank","1010","ASSET"],["capital","3000","EQUITY"],["retained","3010","EQUITY"],["sales","4000","REVENUE"],["cogs","5000","EXPENSE"],["rent","5110","EXPENSE"]].map(([_id,code,type])=>({_id,code,type,name:_id}));
const m=(v={})=>new Map(accounts.map(a=>[a._id,BigInt(v[a._id]||0)]));
const j=(source,lines,extra={})=>({source,reference:"TEST",lines:Object.entries(lines).map(([accountId,n])=>({accountId,debitPaise:Math.max(n,0),creditPaise:Math.max(-n,0)})),...extra});
test("IST boundary, leap date and strict filters",()=>{
 const x=parseQuery({from:"2026-04-01",to:"2027-03-31"});assert.equal(x.from.toISOString(),"2026-03-31T18:30:00.000Z");assert.equal(x.end.toISOString(),"2027-03-31T18:30:00.000Z");
 for(const q of [{from:"2026-02-30",to:"2026-03-01"},{from:"2025-01-01",to:"2026-01-02"},{from:"2026-01-01",to:"2026-01-01",companyId:"x"},{from:["2026-01-01"],to:"2026-01-01"}])assert.throws(()=>parseQuery(q));
});
test("Balance sheet balances, posted retained earnings counted once, FY split and selected P&L",()=>{
 const before=m({bank:10000,capital:-8000,retained:-1000,sales:-1000});
 const during=m({bank:2500,sales:-4000,cogs:1000,rent:500});
 const close=m({bank:12500,capital:-8000,retained:-1000,sales:-5000,cogs:1000,rent:500});
 const r=statements(accounts,before,during,before,close);
 assert.equal(r.balanceSheet.assetsPaise,"12500");assert.equal(r.balanceSheet.totalEquityPaise,"12500");
 assert.equal(r.balanceSheet.priorUnclosedEarningsPaise,"1000");assert.equal(r.balanceSheet.currentFYProfitPaise,"2500");assert.equal(r.profitLoss.netProfitPaise,"2500");assert.equal(r.profitLoss.grossProfitPaise,"3000");
});
test("Cash flow transfer, noncash, opening and reversal reconcile",()=>{
 const rows=[j("CAPITAL_IN",{bank:5000,capital:-5000}),j("MANUAL_INCOME",{cash:1000,sales:-1000}),j("EXPENSE",{rent:600,cash:-600}),j("FUNDS_TRANSFER",{bank:200,cash:-200}),j("REVERSAL",{rent:-600,cash:600},{reversalOf:"exp"}),j("OPENING_BALANCE",{bank:100,capital:-100}),j("UNKNOWN",{cash:10,capital:-10}),j("UNKNOWN",{rent:15,capital:-15})];
 const r=cashFlows(accounts,rows,new Map([["exp","EXPENSE"]]),0n,6110n);
 assert.equal(r.operatingPaise,"1000");assert.equal(r.financingPaise,"5000");assert.equal(r.openingAdjustmentsPaise,"100");assert.equal(r.unclassifiedPaise,"10");assert.equal(r.unclassifiedCount,1);assert.equal(r.closingPaise,"6110");
 assert.throws(()=>cashFlows(accounts,rows,new Map(),0n,1n),/mismatch/);
});
test("Unbalanced totals and missing ledger fail closed",()=>{
 assert.throws(()=>mapTotals(accounts,[{_id:"bank",debit:"100",credit:"0"}]),/imbalance/);
 assert.throws(()=>mapTotals(accounts,[{_id:"missing",debit:"0",credit:"0"}]),/Orphan/);
});
test("Supplier payment is operating cash outflow, purchase invoice is noncash",()=>{
 const a=[...accounts,{_id:"inventory",code:"1100",type:"ASSET"},{_id:"payable",code:"2000",type:"LIABILITY"}];
 const rows=[j("PURCHASE",{inventory:1500,payable:-1500}),j("SUPPLIER_PAYMENT",{payable:500,bank:-500})];
 const r=cashFlows(a,rows,new Map(),2000n,1500n);
 assert.equal(r.operatingPaise,"-500");assert.equal(r.unclassifiedCount,0);
});
