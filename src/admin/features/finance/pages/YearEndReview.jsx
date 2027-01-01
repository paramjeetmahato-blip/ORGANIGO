import { useEffect, useState } from "react";

export default function YearEndReview({ books, request, money }) {
  const [year, setYear] = useState("");
  const [selection, setSelection] = useState("");
  const [revision, setRevision] = useState(0);
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(30000)]);
    setData(null); setBusy(true); setError("");
    request("/company/year-end-review" + (selection ? "?year=" + encodeURIComponent(selection) : ""), "GET", signal)
      .then(result => {
        if (controller.signal.aborted) return;
        if (String(result.companyId) !== String(books.id) || result.reviewOnly !== true ||
            result.postingAllowed !== false || result.coverage !== "POSTED_JOURNALS_ONLY" ||
            !result.window || !Array.isArray(result.checks)) throw Error("Year-end review response mismatch.");
        setData(result);
        setYear(String(result.window.year));
      })
      .catch(e => { if (!controller.signal.aborted) setError(e.message); })
      .finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, [books.id, request, selection, revision]);

  function refresh(event) {
    event.preventDefault();
    if (busy || (year && !/^[0-9]{4}$/.test(year))) return;
    setSelection(year); setRevision(n => n + 1);
  }
  const rows = data ? [
    ["Revenue", data.profitLoss.revenuePaise],
    ["Cost of goods sold", data.profitLoss.costOfGoodsSoldPaise],
    ["Other expenses", data.profitLoss.otherExpensesPaise],
    ["Net profit / loss", data.profitLoss.netProfitPaise],
    ["Assets", data.balanceSheet.assetsPaise],
    ["Liabilities", data.balanceSheet.liabilitiesPaise],
    ["Total equity (including unclosed earnings)", data.balanceSheet.totalEquityPaise],
    ["Opening cash and bank", data.cashFlow.openingPaise],
    ["Closing cash and bank", data.cashFlow.closingPaise]
  ] : [];
  return <section className="fc-ledger-action">
    <h2>Financial year-end review</h2>
    <p>Read-only review of posted journals, not final accounts or tax filing. No closing voucher or carry-forward is posted.</p>
    <form className="fc-ledger-buttons" onSubmit={refresh}>
      <label>Financial year start (April)
        <input inputMode="numeric" pattern="[0-9]{4}" maxLength={4} value={year}
          disabled={busy} onChange={e => setYear(e.target.value)} placeholder="YYYY" />
      </label>
      <button className="st-btn" disabled={busy} type="submit">Review year</button>
    </form>
    {busy && <p role="status">Reconciling posted journals…</p>}
    {error && <p role="alert" className="fc-error">{error}</p>}
    {data && <>
      <p><strong>{data.window.from} to {data.window.asOf} (IST)</strong> · {data.window.yearEnded ? "Completed calendar period" : "Year in progress"}</p>
      <p>Year ends {data.window.yearEnd} · Posting lock: {data.lockedThrough || "None"}</p>
      <div className="st-scroll"><table><thead><tr><th>Posted journal summary</th><th>Amount</th></tr></thead>
        <tbody>{rows.map(([label, amount]) => <tr key={label}><td>{label}</td><td>{money(amount)}</td></tr>)}</tbody>
      </table></div>
      <p>Cash-flow entries requiring classification: {data.cashFlow.unclassifiedCount}</p>
      <h3>Closing prerequisites</h3>
      <ul>{data.checks.map(check => <li key={check.code}>{check.label}: <strong>{check.complete ? "Verified" : "Pending"}</strong></li>)}</ul>
      <p role="status">Final closing disabled until operational reconciliation and annual close workflows are implemented.</p>
    </>}
  </section>;
}
