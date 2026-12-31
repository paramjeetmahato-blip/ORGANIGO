import { useEffect, useState } from "react";
import { JournalTools } from "./CompanyBooks";
import VoucherExportActions from "../features/finance/components/VoucherExportActions";
import "../../styles/admin/VoucherRegister.css";

const types = [
  ["", "All vouchers"],
  ["REC", "Receipt"],
  ["PAY", "Payment"],
  ["CON", "Contra"],
  ["JRN", "Journal"],
  ["REV", "Reversal"],
  ["LEGACY", "Legacy"]
];

function currentYear() {
  const now = new Date(Date.now() + 330 * 60000);
  const y = now.getUTCFullYear();
  return now.getUTCMonth() >= 3 ? y : y - 1;
}

function yearLabel(y) {
  return y + "-" + String(y + 1).slice(-2);
}

export default function VoucherRegister({
  books, accounts, request, money, posted, revision
}) {
  const [type, setType] = useState("");
  const [year, setYear] = useState(
    yearLabel(currentYear())
  );
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [copyStatus, setCopyStatus] = useState("");

  async function copyReference(value) {
    try {
      await navigator.clipboard.writeText(value);
      setCopyStatus("Copied: " + value);
    } catch {
      setCopyStatus("Unable to copy. Select the reference manually.");
    }
  }

  useEffect(() => {
    const controller = new AbortController();

    const params = new URLSearchParams({
      page: String(page)
    });

    if (type) params.set("voucherType", type);
    if (year) params.set("financialYear", year);
    if (query) params.set("search", query);

    setLoading(true);
    setError("");
    setData(null);

    request(
      "/journals?" + params,
      "GET",
      AbortSignal.any([
        controller.signal,
        AbortSignal.timeout(15000)
      ])
    )
      .then(result => {
        if (!controller.signal.aborted) {
          setData(result);
        }
      })
      .catch(err => {
        if (!controller.signal.aborted) {
          setError(err.message);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [type, year, query, page, revision, request]);

  function applySearch(e) {
    e.preventDefault();
    const value = search.trim();

    if (
      value &&
      !/^[A-Za-z0-9 ._/-]{1,100}$/.test(value)
    ) {
      setError("Enter a valid voucher search.");
      return;
    }

    setError("");
    setPage(1);
    setQuery(value);
  }

  const years = Array.from(
    { length: 10 },
    (_, i) => yearLabel(currentYear() - i)
  );

  return (
    <section className="fb-box vr-register">
      <small>{books.name} · COMPANY BOOKS</small>
      <h2>Voucher Register</h2>
      <p>Posted accounting records and voucher history</p>

      <div className="vr-types">
        {types.map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={type === id}
            onClick={() => {
              setType(id);
              setPage(1);
            }}
          >
            <small>{id || "ALL"}</small>
            <strong>{label}</strong>
          </button>
        ))}
      </div>

      <form
        className="vr-filters"
        onSubmit={applySearch}
      >
        <label>
          Search
          <input
            value={search}
            maxLength={100}
            placeholder="Voucher number, transaction ID, UTR or description"
            onChange={e => setSearch(e.target.value)}
          />
        </label>

        <label>
          Financial year
          <select
            value={year}
            onChange={e => {
              setYear(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All years</option>
            {years.map(y => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        </label>

        <button type="submit">Search</button>

        <button
          type="button"
          onClick={() => {
            setSearch("");
            setQuery("");
            setType("");
            setYear("");
            setPage(1);
            setError("");
          }}
        >
          Clear filters
        </button>
      </form>

      {copyStatus && (
        <p role="status" className="vr-copy-status">
          {copyStatus}
        </p>
      )}

      {loading && <p role="status">Loading vouchers…</p>}
      {error && <p role="alert">{error}</p>}

      {!loading && data && (
        <>
          {!data.journals.length && (
            <p>No matching vouchers.</p>
          )}

          {data.journals.map(j => {
            const total = j.lines.reduce(
              (n, line) => n + BigInt(line.debitPaise),
              0n
            );

            return (
              <details className="vr-entry" key={j._id}>
                <summary>
                  <div>
                    <strong>
                      {j.voucherNumber || j.reference}
                    </strong>
                    <small>
                      {j.source.replaceAll("_", " ")}
                      {!j.voucherNumber && " · Legacy"}
                    </small>
                  </div>
                  <div className="vr-amount">
                    <strong>{money(total)}</strong>
                    <small>
                      {j.reversedBy ? "Reversed" : "Posted"}
                    </small>
                  </div>
                </summary>

                <p>{j.description}</p>
                <div className="vr-reference-box">
                  <div>
                    <small>Transaction reference</small>
                    <strong>{j.reference}</strong>
                  </div>

                  <button
                    type="button"
                    onClick={() => copyReference(j.reference)}
                  >
                    Copy reference
                  </button>

                  <div>
                    <small>Bank UTR / External reference</small>
                    <strong>
                      {j.externalReference || "Not provided"}
                    </strong>
                  </div>

                  {j.externalReference && (
                    <button
                      type="button"
                      onClick={() =>
                        copyReference(j.externalReference)
                      }
                    >
                      Copy UTR
                    </button>
                  )}
                </div>
                <p>
                  {new Date(j.postingDate).toLocaleString(
                    "en-IN",
                    { timeZone: "Asia/Kolkata" }
                  )} IST
                </p>

                {j.reversedBy && (
                  <p>Reversed by: {j.reversedBy}</p>
                )}

                {j.reversalOf && (
                  <p>Original journal: {j.reversalOf}</p>
                )}

                <div className="st-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Ledger</th>
                        <th>Debit</th>
                        <th>Credit</th>
                      </tr>
                    </thead>
                    <tbody>
                      {j.lines.map((line, i) => (
                        <tr key={i}>
                          <td>
                            {accounts.find(
                              a => a._id === line.accountId
                            )?.name || line.accountId}
                          </td>
                          <td>{money(line.debitPaise)}</td>
                          <td>{money(line.creditPaise)}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr>
                        <th>Total</th>
                        <th>{money(total)}</th>
                        <th>
                          {money(j.lines.reduce(
                            (n, l) => n + BigInt(l.creditPaise),
                            0n
                          ))}
                        </th>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                <VoucherExportActions
                  entry={j}
                  books={books}
                  accounts={accounts}
                />

                <JournalTools
                  entry={j}
                  books={books}
                  request={request}
                  posted={posted}
                  money={money}
                />
              </details>
            );
          })}

          <div className="fb-actions">
            <button
              disabled={page === 1}
              onClick={() => setPage(n => n - 1)}
            >
              Previous
            </button>
            <span>Page {page}</span>
            <button
              disabled={!data.hasMore}
              onClick={() => setPage(n => n + 1)}
            >
              Next
            </button>
          </div>
        </>
      )}
    </section>
  );
}
