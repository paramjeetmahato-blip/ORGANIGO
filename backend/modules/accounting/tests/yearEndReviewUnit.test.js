const test = require("node:test");
const assert = require("node:assert/strict");
const { reportingWindow, summarize, read } = require("../services/yearEndReview");
const date = value => new Date(value);
test("Year-end review uses exact IST fiscal-year boundary and no future dates", () => {
 const last = reportingWindow({}, date("2027-03-31T18:29:59Z"));
 assert.equal(last.year, 2026);
 assert.equal(last.asOf, "2027-03-31");
 assert.equal(last.yearEnded, false);
 const next = reportingWindow({year:"2026"}, date("2027-03-31T18:30:00Z"));
 assert.equal(next.currentYear, 2027);
 assert.equal(next.yearEnded, true);
 assert.equal(next.yearEnd, "2027-03-31");
 assert.equal(reportingWindow({}, date("2027-01-01T00:00:00Z")).asOf, "2027-01-01");
 assert.equal(reportingWindow({year:"2023"}, date("2027-01-01T00:00:00Z")).yearEnd, "2024-03-31");
});
test("Year-end review rejects injected scope, invalid and future year filters", () => {
 const now = date("2027-01-01T00:00:00Z");
 for (const query of [{companyId:"x"}, {year:"2027"}, {year:["2026"]}, {year:2026}, {year:"1899"}, {year:""}, {year:"2026-04-01"}])
   assert.throws(() => reportingWindow(query, now), {clientStatus:400});
});
test("Reconciled and locked year remains review-only until subledgers are integrated", async () => {
 const window = reportingWindow({year:"2025"}, date("2027-01-01T00:00:00Z"));
 const report = {balanceSheet:{assetsPaise:"100"},profitLoss:{netProfitPaise:"-20"},cashFlow:{openingPaise:"0",closingPaise:"100",netMovementPaise:"100",unclassifiedCount:1,unclassifiedRows:[{reference:"private"}]}};
 const result = summarize(window, {version:1,lockedThrough:"2026-03-31"}, report);
 assert.equal(result.postingAllowed, false);
 assert.equal(result.reviewOnly, true);
 assert.equal(result.checks.find(c=>c.code==="PERIOD_LOCK").complete,true);
 assert.equal(result.checks.find(c=>c.code==="GST_TAX").complete,false);
 assert.equal(result.cashFlow.unclassifiedRows, undefined);
 assert.equal(summarize(window, undefined, report).checks.find(c=>c.code==="PERIOD_LOCK").complete,false);
 await assert.rejects(read("company",window,undefined,null), {clientStatus:503});
});
