import test from "node:test";
import assert from "node:assert/strict";
import {safeText,decimal,csv} from "../src/admin/features/finance/utils/statementExport.js";
import {createFinancialCSV} from "../src/admin/features/finance/utils/financialReportExport.js";
test("text escaping and exact signed INR",()=>{
 for(const text of ["=1+1","  =1","\t@SUM(1)","\uFEFF-1","\r+1"])assert.ok(safeText(text).startsWith("\"'"));
 assert.equal(safeText("test normal"),'"test normal"');assert.equal(safeText('a"b'),'"a""b"');
 assert.equal(decimal("-50001"),"-500.01");
});
test("statement CSV preserves signed numeric values",()=>{
 const report={companyName:"Test",period:{from:"2026-04-01",to:"2026-12-31"},profitLoss:{revenuePaise:"0",costOfGoodsSoldPaise:"0",grossProfitPaise:"0",otherExpensesPaise:"500",netProfitPaise:"-500"},groups:{REVENUE:[],EXPENSE:[]}};
 assert.match(csv(report,"profitLoss"),/"Net profit \/ loss",-5\.00/);
});
test("existing books CSV escapes formulas but not ordinary text",()=>{
 const row={id:"1",reference:"REC-1",source:"MANUAL_INCOME",description:"normal description",postingDate:"2026-12-31T00:00:00Z",debitPaise:"100",creditPaise:"0",runningBalancePaise:"100",externalReference:"  =1+1"};
 const report={kind:"bank",companyName:"Test",period:{from:"2026-04-01",to:"2026-12-31"},exportedAt:row.postingDate,complete:true,hasMore:false,rowCount:1,rows:[row],summary:{openingBalancePaise:"0",closingBalancePaise:"100",debitPaise:"100",creditPaise:"0"}};
 const out=createFinancialCSV(report);assert.match(out,/"normal description"/);assert.match(out,/"'  =1\+1"/);assert.ok(!out.includes("\\n"));
});
