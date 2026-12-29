const test=require("node:test");
const assert=require("node:assert/strict");
const {overviewRange,overviewPipeline,emptyOverview}=require("../utils/companyOverview");
const now=new Date("2026-12-29T02:00:00Z");
test("company cohorts use IST day boundaries",()=>{
  const r=overviewRange({},now);
  assert.equal(r.from,"2026-12-29");
  assert.equal(r.start.toISOString(),"2026-12-28T18:30:00.000Z");
  assert.equal(r.end.toISOString(),"2026-12-29T18:30:00.000Z");
});
test("invalid, future, excessive and injection scopes rejected",()=>{
  for(const query of [{from:"2026-02-30"},{to:"2026-12-30"},{from:"2026-01-01"},{from:"2026-12-29",to:"2026-12-28"},{city:{$ne:null}},{branch:"all"}])assert.throws(()=>overviewRange(query,now));
});
test("strict date and store scope precedes aggregation, no customer fields",()=>{
  const range=overviewRange({},now);
  const pipeline=overviewPipeline(range,[]);
  assert.deepEqual(pipeline[0],{$match:{orderDate:{$gte:range.start,$lt:range.end},"store.branchId":{$in:[]}}});
  assert.equal(JSON.stringify(pipeline).includes("customer"),false);
  assert.match(JSON.stringify(pipeline),/Cashfree Sandbox/);
  assert.equal(emptyOverview().codDue,0);
});
