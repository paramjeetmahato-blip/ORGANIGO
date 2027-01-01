"use strict";
const period = require("./financePeriod");
const statements = require("./financeStatements");

const error = (message, clientStatus = 400) => {
  throw Object.assign(new Error(message), { clientStatus });
};
function reportingWindow(query, now) {
  if (!query || typeof query !== "object" || Array.isArray(query) ||
      Object.keys(query).some(key => key !== "year")) error("Unexpected year-end filter.");
  const today = period.istDay(now);
  const currentYear = Number(today.slice(0, 4)) - (today.slice(5, 7) < "04" ? 1 : 0);
  const raw = Object.hasOwn(query, "year") ? query.year : String(currentYear);
  if (typeof raw !== "string" || !/^[0-9]{4}$/.test(raw) ||
      Number(raw) < 1900 || Number(raw) > currentYear) error("Choose the start year of an existing financial year.");
  const year = Number(raw);
  const from = raw + "-04-01";
  const yearEnd = String(year + 1) + "-03-31";
  const asOf = today < yearEnd ? today : yearEnd;
  return { year, currentYear, from, yearEnd, asOf, today, yearEnded: today > yearEnd };
}
function summarize(window, rawPeriod, report) {
  const lock = period.state(rawPeriod);
  const checks = [
    { code: "YEAR_ENDED", label: "Financial year elapsed (IST)", complete: window.yearEnded },
    { code: "POSTED_JOURNALS", label: "Posted journals reconcile", complete: true },
    { code: "PERIOD_LOCK", label: "Posting dates locked through year end", complete: !!lock.lockedThrough && lock.lockedThrough >= window.yearEnd },
    { code: "BANK_RECONCILIATION", label: "Bank and gateway reconciliation", complete: false },
    { code: "STOCK_RECONCILIATION", label: "Purchase, inventory and carrying value reconciliation", complete: false },
    { code: "AR_AP", label: "Customer and supplier invoice reconciliation", complete: false },
    { code: "GST_TAX", label: "GST and tax reconciliation", complete: false },
    { code: "FINALIZATION", label: "Annual closing and carry-forward workflow", complete: false }
  ];
  return { window, lockedThrough: lock.lockedThrough, checks,
    postingAllowed: false, reviewOnly: true,
    coverage: "POSTED_JOURNALS_ONLY",
    balanceSheet: report.balanceSheet, profitLoss: report.profitLoss,
    cashFlow: Object.fromEntries(["openingPaise","closingPaise","netMovementPaise","unclassifiedCount"].map(k => [k, report.cashFlow[k]]))
  };
}
async function read(companyId, window, rawPeriod, session) {
  if (!companyId || !session?.inTransaction()) error("Protected year-end review required.", 503);
  const report = await statements.buildStatements(companyId, statements.parseQuery({
    from: window.from, to: window.asOf
  }), session);
  return summarize(window, rawPeriod, report);
}
module.exports = { reportingWindow, summarize, read };
