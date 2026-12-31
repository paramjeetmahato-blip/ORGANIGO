import { useEffect, useState } from "react";
import "../../styles/admin/FinancialBooks.css";
import FinancialExportActions from "../features/finance/components/FinancialExportActions";

const types = [
  ["ledger", "Ledger Book", "Account-wise records"],
  ["cash", "Cash Book", "Cash receipts and payments"],
  ["bank", "Bank Book", "Bank receipts and payments"],
  ["day", "Day Book", "All posted vouchers"]
];

function todayIST() {
  return new Date(Date.now() + 330 * 60000)
    .toISOString().slice(0, 10);
}

function currentYear() {
  const date = todayIST();
  const year = Number(date.slice(0, 4));
  return Number(date.slice(5, 7)) >= 4 ? year : year - 1;
}

function yearRange(year) {
  return {
    from: year + "-04-01",
    to: year === currentYear()
      ? todayIST()
      : (year + 1) + "-03-31"
  };
}

export default function FinancialBooks({
  books, accounts, request, money, revision
}) {
  const [kind, setKind] = useState("bank");
  const [account, setAccount] = useState("1010");
  const [year, setYear] = useState(String(currentYear()));
  const [dates, setDates] = useState(() => yearRange(currentYear()));
  const [applied, setApplied] = useState(() => yearRange(currentYear()));
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const params = new URLSearchParams({
    from: applied.from,
    to: applied.to,
    page: String(page)
  });

  if (kind === "ledger") params.set("account", account);

  const path = "/books/" + kind + "?" + params;
  const queryKey = JSON.stringify([books.id, path, revision, refresh]);

  useEffect(() => {
    const controller = new AbortController();

    setLoading(true);
    setError("");
    setData(null);

    request(path, "GET", AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(30000)
    ]))
      .then(result => {
        if (!controller.signal.aborted) {
          setData({ key: queryKey, result });
        }
      })
      .catch(err => {
        if (!controller.signal.aborted) setError(err.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [path, queryKey, request]);

  const report = data?.key === queryKey ? data.result : null;
  const summary = report?.summary;
  const liquid = kind === "bank" || kind === "cash";

  function balance(value) {
    if (value === null || value === undefined) return "—";

    const amount = BigInt(value);

    if (amount === 0n) return money(0n);

    return money(amount < 0n ? -amount : amount) +
      (amount < 0n ? " Cr" : " Dr");
  }

  function apply(e) {
    e.preventDefault();

    if (!dates.from || !dates.to || dates.from > dates.to) {
      setError("Select a valid date range.");
      return;
    }

    const days =
      (Date.parse(dates.to) - Date.parse(dates.from)) /
      86400000 + 1;

    if (days > 366) {
      setError("Select a period of at most 366 days.");
      return;
    }

    setApplied({ ...dates });
    setPage(1);
    setRefresh(n => n + 1);
  }

  function selectYear(value) {
    setYear(value);

    if (value) {
      const range = yearRange(Number(value));
      setDates(range);
      setApplied(range);
      setPage(1);
    }
  }

  const cards = summary ? [
    ...(kind !== "day"
      ? [["Opening balance", balance(summary.openingBalancePaise)]]
      : []),
    [liquid ? "Total receipts" : "Total debit", money(summary.debitPaise)],
    [liquid ? "Total payments" : "Total credit", money(summary.creditPaise)],
    ...(kind !== "day"
      ? [["Closing balance", balance(summary.closingBalancePaise)]]
      : [])
  ] : [];

  return (
    <section className="fb-box financial-books">
      <small>{books.name} · COMPANY BOOKS</small>
      <h2>Financial Books</h2>
      <p>Read-only accounting reports from posted journals.</p>

      <div className="fbooks-types">
        {types.map(([id, label, description]) => (
          <button key={id} type="button"
            aria-pressed={kind === id}
            onClick={() => {
              setKind(id);
              setPage(1);
            }}>
            <strong>{label}</strong>
            <span>{description}</span>
          </button>
        ))}
      </div>

      <form className="fbooks-filters" onSubmit={apply}>
        <label>
          Financial year
          <select value={year}
            onChange={e => selectYear(e.target.value)}>
            <option value="">Custom period</option>
            {Array.from({ length: 10 }, (_, i) => currentYear() - i)
              .map(y => (
                <option key={y} value={String(y)}>
                  {y}-{String(y + 1).slice(-2)}
                </option>
              ))}
          </select>
        </label>

        <label>
          From
          <input type="date" required value={dates.from}
            onChange={e => {
              setYear("");
              setDates(d => ({ ...d, from: e.target.value }));
            }} />
        </label>

        <label>
          To
          <input type="date" required value={dates.to}
            onChange={e => {
              setYear("");
              setDates(d => ({ ...d, to: e.target.value }));
            }} />
        </label>

        {kind === "ledger" && (
          <label>
            Ledger account
            <select value={account}
              onChange={e => {
                setAccount(e.target.value);
                setPage(1);
              }}>
              {accounts.map(a => (
                <option key={a.code} value={a.code}>
                  {a.code} · {a.name}
                </option>
              ))}
            </select>
          </label>
        )}

        <button className="fb-primary" type="submit">
          Apply filters
        </button>
      </form>

      {loading && <p role="status">Loading financial report…</p>}
      {error && <p role="alert">{error}</p>}

      {!loading && report && (
        <>
          <div className="fbooks-heading">
            <h3>{types.find(t => t[0] === kind)?.[1]}</h3>
            <span>{applied.from} to {applied.to} · IST</span>
          </div>

          {report.account && (
            <p>{report.account.code} · {report.account.name}</p>
          )}

          <FinancialExportActions
            key={queryKey}
            kind={kind}
            account={account}
            period={applied}
            request={request}
            companyId={books.id}
          />

          <div className="fbooks-stats">
            {cards.map(([label, value]) => (
              <div key={label}>
                <span>{label}</span>
                <strong>{value}</strong>
              </div>
            ))}
          </div>

          {kind === "day" && (
            <p>Day Book shows balanced journal totals, not cash balances.</p>
          )}

          {!report.rows.length && (
            <p>No posted transactions on this page.</p>
          )}

          {report.rows.length > 0 && (
            <div className="fbooks-table-wrap">
              <table className="fbooks-table">
                <thead>
                  <tr>
                    <th>Date / Particulars</th>
                    <th>{liquid ? "Receipt" : "Debit"}</th>
                    <th>{liquid ? "Payment" : "Credit"}</th>
                    {kind !== "day" && <th>Balance</th>}
                  </tr>
                </thead>
                <tbody>
                  {report.rows.map(row => (
                    <tr key={row.id}>
                      <td>
                        <details>
                          <summary>
                            <strong>{row.description}</strong>
                            <span>{row.voucherNumber || row.reference}</span>
                            <span>
                              {new Date(row.postingDate).toLocaleString(
                                "en-IN", { timeZone: "Asia/Kolkata" }
                              )}
                            </span>
                          </summary>

                          <p>{row.source.replaceAll("_", " ")}</p>
                          <p>Reference: {row.reference}</p>
                          {row.externalReference && (
                            <p>UTR: {row.externalReference}</p>
                          )}
                          {row.reversalOf && (
                            <p>Reversal of: {row.reversalOf}</p>
                          )}

                          <div className="fbooks-lines">
                            {row.lines.map((line, i) => (
                              <div key={i}>
                                <strong>{line.code} · {line.name}</strong>
                                <span>Dr {money(line.debitPaise)}</span>
                                <span>Cr {money(line.creditPaise)}</span>
                              </div>
                            ))}
                          </div>
                        </details>
                      </td>
                      <td>{money(row.debitPaise)}</td>
                      <td>{money(row.creditPaise)}</td>
                      {kind !== "day" && (
                        <td>{balance(row.runningBalancePaise)}</td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <p>Summary totals cover the entire selected period.</p>

          <div className="fb-actions">
            <button type="button" disabled={page === 1}
              onClick={() => setPage(n => n - 1)}>
              Previous
            </button>
            <span>Page {page}</span>
            <button type="button" disabled={!report.hasMore}
              onClick={() => setPage(n => n + 1)}>
              Next
            </button>
          </div>
        </>
      )}
    </section>
  );
}
