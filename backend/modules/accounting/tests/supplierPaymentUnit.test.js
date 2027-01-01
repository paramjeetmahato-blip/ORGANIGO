"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {parse,balance,planAllocations,journalReference,enabled}=require("../services/supplierPayment");
const Payment=require("../models/SupplierPayment");
const id=n=>String(n).padStart(24,"0");
const base={companyId:id(1),supplierId:id(2),reference:"BANK-001",fund:"1010",total:"15.25",confirmPaid:true,
 allocations:[{invoiceId:id(3),amount:"10.25"},{invoiceId:id(4),amount:"5.00"}]};
const body=(data=base,pdf="%PDF-1.4\nTEST\n%%EOF")=>Buffer.from(JSON.stringify(data)+"\n"+pdf);
test("Exact supplier payment identity, normalized reference and stable allocation replay",()=>{
 const a=parse(body()),b=parse(body({...base,reference:"bank-001",allocations:[...base.allocations].reverse()}));
 assert.equal(a.totalPaise,1525);assert.equal(a.referenceKey,"BANK-001");assert.equal(a.fingerprint,b.fingerprint);
 assert.notEqual(parse(body({...base,fund:"1000"})).fingerprint,a.fingerprint);
 assert.notEqual(parse(body(base,"%PDF-1.4\nOther\n%%EOF")).fingerprint,a.fingerprint);
 assert.equal(journalReference(id(1),a.referenceKey),journalReference(id(1),b.referenceKey));
 assert.notEqual(journalReference(id(1),a.referenceKey),journalReference(id(9),a.referenceKey));
 assert.equal(enabled(),false);
});
test("Malformed, fractional, unconfirmed, injected, duplicate and unmatched allocations reject",()=>{
 for(const m of [{...base,total:"15.24"},{...base,total:"15.255"},{...base,confirmPaid:false},{...base,actor:id(9)},
 {...base,fund:"2000"},{...base,reference:" \u0000 "},{...base,allocations:[base.allocations[0],base.allocations[0]],total:"20.50"},
 {...base,allocations:[{invoiceId:id(3),amount:15.25}]},{...base,allocations:[]}])assert.throws(()=>parse(body(m)));
 assert.throws(()=>parse(body(base,"")),/PDF/);
});
test("Invoice balances, multiple allocations, company and supplier isolation and overpayment",()=>{
 const rows=[{_id:id(3),organizationId:id(1),supplierId:id(2),branchId:id(5),invoiceNumber:"INV-1",totalPaise:2000},{_id:id(4),organizationId:id(1),supplierId:id(2),branchId:id(6),invoiceNumber:"INV-2",totalPaise:500}];
 const input=parse(body());
 assert.deepEqual(balance(rows[0],975n),{paidPaise:975,returnedPaise:0,duePaise:1025,paymentStatus:"PARTIAL"});
 assert.equal(balance(rows[1],500n).paymentStatus,"PAID");
 assert.equal(balance(rows[1]).paymentStatus,"UNPAID");
 assert.equal(balance(rows[1],0n,500n).paymentStatus,"RETURNED");
 assert.equal(balance(rows[1],100n,400n).paymentStatus,"SETTLED");
 assert.throws(()=>planAllocations(rows,new Map([[id(3),975n]]),input,new Map([[id(3),{total:1n}]])),/outstanding/);
 assert.deepEqual(planAllocations(rows,new Map([[id(3),975n]]),input).map(a=>a.amountPaise),[1025,500]);
 assert.throws(()=>planAllocations(rows,new Map([[id(3),976n]]),input),/outstanding/);
 assert.throws(()=>planAllocations(rows.slice(0,1),new Map(),input),/supplier and company/);
 assert.throws(()=>planAllocations([{...rows[0],supplierId:id(9)},rows[1]],new Map(),input),/supplier and company/);
 assert.throws(()=>balance(rows[0],2001n),/inconsistent/);
});
test("Immutable payment schema rejects unbalanced and duplicated allocations",async()=>{
 const data={organizationId:id(1),supplierId:id(2),journalId:id(8),postedBy:id(9),reference:"BANK-001",referenceKey:"BANK-001",fingerprint:"a".repeat(64),fund:"1010",totalPaise:100,postedAt:new Date(),voucherNumber:"PAY-TEST",allocations:[{invoiceId:id(3),branchId:id(5),invoiceNumber:"INV-1",amountPaise:100}]};
 await new Payment(data).validate();
 await assert.rejects(new Payment({...data,totalPaise:99}).validate(),/allocations/);
 await assert.rejects(new Payment({...data,totalPaise:200,allocations:[data.allocations[0],data.allocations[0]]}).validate(),/allocations/);
});
