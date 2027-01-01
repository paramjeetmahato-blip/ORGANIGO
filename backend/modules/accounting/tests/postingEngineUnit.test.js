"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const mongoose=require("mongoose");
const crypto=require("node:crypto");
const {validateLines,cashOutflows,assertCashFloor,validateData,checkSourcePolicy,beginPosting,totals,lockCompanyFinance}=require("../services/postingEngine");
const id=()=>new mongoose.Types.ObjectId();
const companyId=id(),other=id();
const a=(code,type,scope)=>({_id:id(),code,type,isActive:true,...(scope?{companyId:scope,group:"OTHER_EXPENSE"}:{})});
const bank=a("1010","ASSET"),cash=a("1000","ASSET"),capital=a("3000","EQUITY"),inventory=a("1100","ASSET"),expense=a("5110","EXPENSE"),payable=a("2000","LIABILITY"),sales=a("4000","REVENUE"),foreign=a("90000001","EXPENSE",other);
const accounts=[bank,cash,capital,inventory,expense,payable,sales,foreign];
const line=(dr,cr,amount=100)=>[{accountId:dr._id,debitPaise:amount,creditPaise:0},{accountId:cr._id,debitPaise:0,creditPaise:amount}];
test("exact balanced paise, positive single-sided lines and bounded totals",()=>{
 assert.deepEqual(validateLines(line(bank,capital),accounts,companyId),{debit:100n,credit:100n});
 for(const invalid of [[...line(bank,capital),{accountId:expense._id,debitPaise:1,creditPaise:0}],
  line(bank,capital,0),line(bank,capital,0.1),line(bank,capital,-1),line(bank,capital,"100"),
  [{...line(bank,capital)[0],creditPaise:1},line(bank,capital)[1]],
  [...line(bank,capital,Number.MAX_SAFE_INTEGER),...line(bank,cash,1)],
  [{...line(bank,capital)[0],injected:true},line(bank,capital)[1]]])
  assert.throws(()=>validateLines(invalid,accounts,companyId),{clientStatus:409});
});
test("foreign, missing and inactive accounts fail closed; historical reversal may use inactive known account",()=>{
 assert.throws(()=>validateLines(line(bank,foreign),accounts,companyId),{clientStatus:409});
 assert.throws(()=>validateLines(line(bank,a("5199","EXPENSE")),accounts,companyId),{clientStatus:409});
 const inactive=accounts.map(x=>x===expense?{...x,isActive:false}:x);
 assert.throws(()=>validateLines(line(bank,expense),inactive,companyId),{clientStatus:409});
 assert.doesNotThrow(()=>validateLines(line(bank,expense),inactive,companyId,{reversal:true}));
});
test("cash and bank floors are separate; credits and debits net exactly",()=>{
 const out=cashOutflows(line(expense,bank,101),accounts,companyId);
 assert.throws(()=>assertCashFloor(out,new Map([[String(bank._id),100n],[String(cash._id),10000n]])),{clientStatus:409});
 assert.doesNotThrow(()=>assertCashFloor(out,new Map([[String(bank._id),101n]])));
 const net=cashOutflows([...line(bank,expense,50),...line(expense,bank,100)],accounts,companyId);
 assert.equal(net.get(String(bank._id)),50n);
});
test("protected journal fields and disabled automated sources cannot be injected",()=>{
 const data={source:"CAPITAL_IN",reference:"BOOK-TEST",description:"Capital receipt",lines:line(bank,capital),contributorId:id()};
 assert.doesNotThrow(()=>validateData(data));
 for(const invalid of [{...data,companyId},{...data,postedBy:id()},{...data,voucherNumber:"FAKE"},{...data,source:"PURCHASE"},{...data,source:"SUPPLIER_PAYMENT"},{...data,source:"PURCHASE_RETURN"},{...data,source:"ORDER"},{...data,requestKey:crypto.randomUUID()},{...data,reversalOf:null},{...data,source:"REVERSAL"}])
  assert.throws(()=>validateData(invalid),{clientStatus:409});
});
test("source-specific rule rejects protected accounts that happen to balance",()=>{
 const check=(source,lines,extra={})=>checkSourcePolicy({source,lines,...extra},accounts,companyId);
 assert.doesNotThrow(()=>check("CAPITAL_IN",line(bank,capital),{contributorId:id()}));
 assert.doesNotThrow(()=>check("CAPITAL_OUT",line(capital,bank),{contributorId:id()}));
 assert.doesNotThrow(()=>check("FUNDS_TRANSFER",line(cash,bank)));
 assert.doesNotThrow(()=>check("SUPPLIER_PAYMENT",line(payable,bank),{hasProof:true}));
 assert.doesNotThrow(()=>check("PURCHASE_RETURN",line(payable,inventory),{hasProof:true,branchId:id()}));
 assert.doesNotThrow(()=>check("EXPENSE",line(expense,bank)));
 assert.doesNotThrow(()=>check("MANUAL_INCOME",line(bank,sales)));
 assert.doesNotThrow(()=>check("GENERAL_JOURNAL",line(expense,sales)));
 assert.doesNotThrow(()=>check("OPENING_BALANCE",line(bank,capital),{hasProof:true}));
 for(const [source,lines,extra] of [["CAPITAL_IN",line(bank,payable),{contributorId:id()}],["CAPITAL_IN",line(bank,capital),{}],
  ["PURCHASE_RETURN",line(payable,bank),{hasProof:true,branchId:id()}],["PURCHASE_RETURN",line(payable,inventory),{}],["SUPPLIER_PAYMENT",line(payable,bank),{}],["SUPPLIER_PAYMENT",line(bank,payable),{hasProof:true}],["EXPENSE",line(inventory,bank),{}],["MANUAL_INCOME",line(bank,payable),{}],["FUNDS_TRANSFER",line(bank,bank),{}],
  ["GENERAL_JOURNAL",line(inventory,payable),{}],["OPENING_BALANCE",line(inventory,payable),{hasProof:true}],
  ["OPENING_BALANCE",line(bank,capital),{hasProof:false}]])
  assert.throws(()=>check(source,lines,extra),{clientStatus:409});
});
test("engine, lock and totals reject missing transactions and unbound company filters",async()=>{
 await assert.rejects(beginPosting({companyId,actorId:id(),session:{inTransaction:()=>false}}),{clientStatus:503});
 await assert.rejects(lockCompanyFinance(companyId,null),{clientStatus:503});
 await assert.rejects(totals({inTransaction:()=>true},{}),{clientStatus:503});
 await assert.rejects(totals({inTransaction:()=>true},{companyId,foreign:true}),{clientStatus:503});
});

test("COGS source is restricted to protected delivery and exact inventory credit",()=>{
 const cogs=a("5000","EXPENSE"),all=[...accounts,cogs],branchId=id();
 const data={source:"ORDER_COGS",reference:"COGS-TEST",description:"Delivery",branchId,hasProof:false,lines:line(cogs,inventory,429)};
 assert.throws(()=>validateData(data),{clientStatus:409});
 assert.throws(()=>validateData(data,true),{clientStatus:409});
 assert.doesNotThrow(()=>validateData(data,"ORDER_COGS"));
 assert.doesNotThrow(()=>checkSourcePolicy(data,all,companyId));
 for(const bad of [{...data,hasProof:true},{...data,branchId:null},{...data,lines:line(inventory,cogs,429)},{...data,lines:line(cogs,bank,429)}])
  assert.throws(()=>checkSourcePolicy(bad,all,companyId),{clientStatus:409});
});
