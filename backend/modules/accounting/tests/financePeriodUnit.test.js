const test=require("node:test"),assert=require("node:assert/strict");
const p=require("../services/financePeriod");
const companyId="a".repeat(24),now=new Date("2027-01-01T18:29:59.999Z");
const body={companyId,action:"LOCK",lockedThrough:"2027-01-01",expectedVersion:0,expectedLockedThrough:null,reason:"Checked closing records"};
test("period calendar uses IST boundary and validates leap day",()=>{
 assert.equal(p.istDay(now),"2027-01-01");
 assert.equal(p.istDay(new Date(now.getTime()+1)),"2027-01-02");
 assert.equal(p.validDay("2028-02-29"),true);assert.equal(p.validDay("2027-02-29"),false);
});
test("period close blocks inclusive date and allows next day",()=>{
 const result=p.change(undefined,body,companyId,now);
 assert.deepEqual(result.next,{version:1,lockedThrough:"2027-01-01"});
 assert.throws(()=>p.assertOpen(result.next,now),{clientStatus:409});
 p.assertOpen(result.next,new Date(now.getTime()+1));
});
test("invalid, stale, foreign or injected changes fail closed",()=>{
 for(const patch of [{lockedThrough:"2027-01-02"},{companyId:"b".repeat(24)},{actorId:"x"},{reason:"x"},{expectedVersion:1}])assert.throws(()=>p.change(undefined,{...body,...patch},companyId,now));
 assert.throws(()=>p.assertOpen({version:1,lockedThrough:42},now),{clientStatus:503});
});
test("reopen requires explicit action, current version and reason",()=>{
 const before=p.change(undefined,body,companyId,now).next;
 assert.throws(()=>p.change(before,body,companyId,now),{clientStatus:409});
 const change=p.change(before,{...body,action:"REOPEN",lockedThrough:null,expectedVersion:1,expectedLockedThrough:before.lockedThrough},companyId,now);
 assert.deepEqual(change.next,{version:2,lockedThrough:null});
 p.assertOpen(change.next,now);
});
