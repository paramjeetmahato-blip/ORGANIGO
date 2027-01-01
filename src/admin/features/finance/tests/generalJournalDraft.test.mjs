import test from "node:test";
import assert from "node:assert/strict";
import {journalPaise,journalTotals} from "../utils/generalJournalDraft.js";
const allowed=new Set(["5110","90000001","90000002"]);
const lines=[{code:"5110",side:"DEBIT",amount:"2.25"},{code:"90000001",side:"DEBIT",amount:"3.75"},{code:"90000002",side:"CREDIT",amount:"6"}];
test("Exact paise rejects malformed and nonpositive inputs",()=>{
 assert.equal(journalPaise("12345678901.23"),1234567890123n);
 for(const value of ["","-1","0","0.000","1.001","1e3",1,"123456789012.00",null])assert.equal(journalPaise(value),null);
});
test("Multi-line totals, distinct accounts, side and allowlist checks",()=>{
 assert.deepEqual(journalTotals(lines,allowed),{debit:600n,credit:600n,difference:0n,balanced:true});
 for(const patch of [{code:"1010"},{code:"90000001"},{side:"OTHER"},{amount:"5"}]){
  assert.equal(journalTotals([{...lines[0],...patch},...lines.slice(1)],allowed).balanced,false);
 }
 assert.equal(journalTotals([],allowed).balanced,false);
 assert.equal(journalTotals(null,allowed).balanced,false);
});
