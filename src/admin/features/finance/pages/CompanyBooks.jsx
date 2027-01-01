import { useRef, useState, useSyncExternalStore } from "react";
import "../styles/CompanyBooks.css";
import {
  PENDING_UNAVAILABLE, readPending, subscribePending, claimPending, releasePending
} from "../utils/pendingTransaction";

export function usePendingTransaction(companyId) {
  return useSyncExternalStore(subscribePending, () => readPending(companyId), () => "");
}

const labels = {
  CAPITAL_IN: "Capital deposit",
  CAPITAL_OUT: "Capital withdrawal",
  EXPENSE: "Expense",
  MANUAL_INCOME: "Income",
  FUNDS_TRANSFER: "Cash / bank transfer",
};
const funds = { 1000: "Cash in hand", 1010: "Bank" };
function emptyEntry() {
  return {
    source: "CAPITAL_IN",
    person: "",
    category: "",
    fund: "1010",
    amount: "",
    description: "",
    externalReference: "",
  };
}
function Entry({ books, accounts, request, posted, money }) {
  const [v, set] = useState(emptyEntry);
  const requestKey = useRef(null);
  const pendingPayload = useRef(null); // Exact Blob lives in memory only.
  const pending = usePendingTransaction(books.id);
  const [recoveryMessage, setRecoveryMessage] = useState("");
  const [file, attach] = useState(null);
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const [review, show] = useState(false);
  const [preview, setPreview] = useState(null);
  const lock = useRef(false);
  const capital = v.source.startsWith("CAPITAL_"),
    transfer = v.source === "FUNDS_TRANSFER";
  const outgoing = ["CAPITAL_OUT", "EXPENSE", "FUNDS_TRANSFER"].includes(v.source);
  const person = books.people.find((p) => p.id === v.person);
  const choices = accounts.filter(
    (a) =>
      a.isActive && (!a.companyId || String(a.companyId)===String(books.id)) &&
      (v.source === "EXPENSE"
        ? a.type === "EXPENSE" && (a.code.startsWith("51") || String(a.companyId) === String(books.id))
        : a.type === "REVENUE" && a.code !== "4190"),
  );
  const category = choices.find((a) => a.code === v.category);
  const opposite = v.fund === "1000" ? "Bank" : "Cash in hand";
  const amount = /^\d{1,11}(\.\d{1,2})?$/.test(v.amount)
    ? BigInt(v.amount.split(".")[0]) * 100n + BigInt((v.amount.split(".")[1] || "").padEnd(2, "0"))
    : 0n;
  const available = BigInt(v.fund === "1000" ? books.cash : books.bank);
  function field(k) {
    return {
      value: v[k],
      onChange: (e) => {
        set({ ...v, [k]: e.target.value, ...(k === "source" ? { person: "", category: "" } : {}) });
        fail("");
      },
    };
  }
  function resetDraft() {
    pendingPayload.current = null;
    requestKey.current = null;
    set(emptyEntry());
    attach(null);
    show(false);
    setPreview(null);
  }
  async function confirmedPosted(key, result) {
    if (!result.id || !result.reference || !result.voucherNumber) {
      throw Error("Posting response could not be verified. Check transaction status.");
    }
    await releasePending(books.id, key);
    resetDraft();
    posted(result);
  }

  async function recover(action) {
    if (lock.current || !pending || pending === PENDING_UNAVAILABLE) return;
    const key = pending;
    if (readPending(books.id) !== key) return fail("Recovery changed in another tab. Check the current status.");
    if (action === "cancel" && !window.confirm(
      "Cancel this request only if it has not already posted? A posted journal will not be reversed."
    )) return;
    if (action === "retry" && pendingPayload.current?.key !== key) {
      return fail("Original transaction details are no longer in memory. Check status or safely cancel.");
    }

    lock.current = true;
    wait(true);
    fail("");
    setRecoveryMessage("");
    try {
      if (action === "retry") {
        const result = await request("/company", "POST", undefined, pendingPayload.current.body);
        await confirmedPosted(key, result);
        return;
      }

      const body = new Blob([JSON.stringify({ companyId: books.id, requestKey: key })], {
        type: "application/json"
      });
      const result = await request("/company/recovery/" + action, "POST", undefined, body);
      if (result.recoveryStatus === "POSTED") {
        await confirmedPosted(key, result);
      } else if (result.recoveryStatus === "CANCELLED") {
        await releasePending(books.id, key);
        resetDraft();
        setRecoveryMessage("Previous request is cancelled. It cannot post later. Verify the actual payment before recording again.");
      } else if (result.recoveryStatus === "UNKNOWN" && action === "status") {
        setRecoveryMessage("No journal has been found yet. The original request may still be in progress. Do not create a duplicate entry.");
      } else {
        throw Error("Unexpected recovery status. Do not post a new transaction.");
      }
    } catch (err) {
      fail(err.message + " Check status again before recording another transaction.");
    } finally {
      lock.current = false;
      wait(false);
    }
  }

  async function submit(e) {
    e.preventDefault();
    if (lock.current) return;
    if (!books.active) return fail("Posting requires an approved, active company.");
    if (readPending(books.id)) return fail("Resolve the pending transaction before posting.");
    if (pendingPayload.current) {
      return fail("A previous request was resolved in another tab. Refresh finance records.");
    }

    if (!amount) return fail("Enter a positive amount with up to two decimal places.");
    if (outgoing && amount > available) return fail("Insufficient funds in " + funds[v.fund] + ".");
    if (v.source === "CAPITAL_OUT" && (!person || amount > BigInt(person.posted)))
      return fail("Withdrawal exceeds posted capital.");
    if (
      v.externalReference.trim().length > 100 ||
      /[\x00-\x1F\x7F]/.test(v.externalReference)
    ) {
      return fail("Invalid external reference.");
    }
    if (v.description.trim().length < 5) return fail("Enter a description of at least five characters.");
    if (file && (!file.size || file.size > 5242880)) return fail("Choose a non-empty PDF, up to 5 MB.");
    if (!review) {
      lock.current = true;
      wait(true);
      fail("");
      setPreview(null);

      try {
        if (!requestKey.current) {
          requestKey.current = crypto.randomUUID();
        }
        const payload = new Blob(
          [JSON.stringify({
            ...v,
            companyId: books.id,
            requestKey: requestKey.current
          }) + "\n",
            ...(file ? [file] : [])],
          { type: "application/octet-stream" }
        );

        const result = await request(
          "/company/preview", "POST", undefined, payload
        );

        if (!result.preview || !result.balanced) {
          throw Error("Could not verify journal balance.");
        }

        setPreview(result);
        show(true);
      } catch (err) {
        fail(err.message);
      } finally {
        lock.current = false;
        wait(false);
      }

      return;
    }

    if (!preview?.balanced) {
      return fail("Review the journal before posting.");
    }
    lock.current = true;
    wait(true);
    fail("");
    setRecoveryMessage("");
    const key = requestKey.current;
    try {
      const payload = new Blob(
        [JSON.stringify({ ...v, companyId: books.id, requestKey: key }) + "\n",
          ...(file ? [file] : [])],
        { type: "application/octet-stream" }
      );
      // Record the opaque key BEFORE sending any money-posting request.
      // No upload happens if durable browser storage cannot be confirmed.
      await claimPending(books.id, key);
      pendingPayload.current = { key, body: payload };
      const result = await request("/company", "POST", undefined, payload);
      await confirmedPosted(key, result);
    } catch (err) {
      fail(err.message + (pendingPayload.current
        ? " Posting could not be confirmed here. Use transaction recovery."
        : " No posting request was sent by this attempt."));
    } finally {
      lock.current = false;
      wait(false);
    }
  }

  if (pending === PENDING_UNAVAILABLE) {
    return (
      <section className="fb-recovery" role="alert">
        <h2>Recovery storage unavailable</h2>
        <p>Posting is blocked because the browser cannot safely read recovery information. Restore storage access and check Vouchers. Do not clear browser data to bypass this warning.</p>
        {error && <p>{error}</p>}
      </section>
    );
  }

  if (pending) {
    return (
      <section className="fb-recovery">
        <h2>Transaction recovery</h2>
        <strong>Awaiting confirmation</strong>
        <p>Check whether the previous request posted before recording another entry. This does not move money or reverse a posted voucher.</p>
        {recoveryMessage && <p role="status">{recoveryMessage}</p>}
        {error && <p role="alert">{error}</p>}
        <div className="fb-actions">
          <button type="button" className="fb-primary" disabled={busy} onClick={() => recover("status")}>
            {busy ? "Checking…" : "Check transaction status"}
          </button>
          {pendingPayload.current?.key === pending && books.active && (
            <button type="button" disabled={busy} onClick={() => recover("retry")}>Retry exact request</button>
          )}
          <button type="button" disabled={busy} onClick={() => recover("cancel")}>Safely cancel request</button>
        </div>
        {pendingPayload.current?.key !== pending && (
          <p>After refresh, original form details and PDF are not stored. Check status or safely cancel before re-entering the transaction.</p>
        )}
      </section>
    );
  }

  if (pendingPayload.current && !busy) {
    return (
      <section className="fb-recovery">
        <h2>Recovery changed in another tab</h2>
        <p>Refresh your finance records before recording a new transaction.</p>
        <button type="button" onClick={() => window.location.reload()}>Refresh finance page</button>
      </section>
    );
  }

  return (
    <form onSubmit={submit} autoComplete="off">
      <h2>{review ? "Review entry" : "Record a transaction"}</h2>
      <p>
        Only record transactions that already happened. Posting uses the current date and does not move
        money.
      </p>
      <fieldset hidden={review} disabled={review || busy}>
        <label>
          Entry type
          <select {...field("source")}>
            {Object.entries(labels).map(([k, s]) => (
              <option key={k} value={k}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <label>
          {transfer ? "Transfer from" : outgoing ? "Paid from" : "Received in"}
          <select {...field("fund")}>
            {Object.entries(funds).map(([k, s]) => (
              <option key={k} value={k}>
                {s} · {money(k === "1000" ? books.cash : books.bank)}
              </option>
            ))}
          </select>
        </label>
        {capital ? (
          <label>
            Contributor
            <select required {...field("person")}>
              <option value="">Select a person</option>
              {books.people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · …{p.id.slice(-6)} · {money(p.posted)} posted
                </option>
              ))}
            </select>
            {!books.people.length && "Add someone in My Company → Ownership first."}
          </label>
        ) : transfer ? (
          <label>
            Transfer to
            <input disabled value={opposite} />
          </label>
        ) : (
          <label>
            Category
            <select required {...field("category")}>
              <option value="">Select account</option>
              {choices.map((a) => (
                <option key={a.code} value={a.code}>
                  {a.name}
                </option>
              ))}
            </select>
            <small>Missing a category? Create a company ledger in Chart of Accounts.</small>
          </label>
        )}
        <label>
          Amount (₹)
          <input required inputMode="decimal" maxLength={14} placeholder="0.00" {...field("amount")} />
        </label>
        <label>
          Transaction reference
          <input
            readOnly
            value="Automatically generated on posting"
          />
        </label>

        <label>
          Bank UTR / External reference (optional)
          <input
            maxLength={100}
            placeholder="Bank UTR or receipt ID"
            {...field("externalReference")}
          />
        </label>
        <label>
          Description
          <input required maxLength={250} placeholder="Purpose of this entry" {...field("description")} />
        </label>
        <label className="fb-wide">
          Payment proof or bill · optional trusted PDF up to 5 MB
          <input
            type="file"
            accept=".pdf,application/pdf"
            onChange={(e) => attach(e.target.files[0] || null)}
          />
        </label>
      </fieldset>
      {review && (
        <div className="fb-review">
          <h3>
            {labels[v.source]} · {money(amount)}
          </h3>
          <p>{person ? person.name + " · …" + person.id.slice(-6) : category?.name || "To " + opposite}</p>
          <p>
            {funds[v.fund]} · {money(available)} → {money(available + (outgoing ? -amount : amount))}
          </p>
          <p>
            Transaction reference and voucher number
            will be assigned on successful posting.
          </p>
          <p>
            External reference: {v.externalReference || "Not provided"}
          </p>
          <p>
            {v.description}
          </p>
          <p>{file ? "Attached PDF · " + file.name : "No document attached"}</p>
          {preview && (
            <section className="fb-journal-preview">
              <h3>Automatic journal entry</h3>
              <div className="st-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Ledger account</th>
                      <th>Debit</th>
                      <th>Credit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.lines.map((line, i) => (
                      <tr key={i}>
                        <td>{line.code} · {line.name}</td>
                        <td>{money(line.debitPaise)}</td>
                        <td>{money(line.creditPaise)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th>Total</th>
                      <th>{money(preview.totalDebitPaise)}</th>
                      <th>{money(preview.totalCreditPaise)}</th>
                    </tr>
                  </tfoot>
                </table>
              </div>

              <p className="fb-preview-balanced">
                Balanced journal · Difference {money(preview.differencePaise)}
              </p>

              <div className="fb-row">
                <span>Profit / loss impact</span>
                <strong>{money(preview.profitImpactPaise)}</strong>
              </div>

              <p>
                Preview only. Balances will be validated again before posting.
              </p>
            </section>
          )}

          <strong>Posted entries can only be corrected with a reversal.</strong>
        </div>
      )}
      {recoveryMessage && <p role="status">{recoveryMessage}</p>}
      {error && <p role="alert">{error}</p>}
      <div className="fb-actions">
        {review && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              requestKey.current = null;
              show(false);
              setPreview(null);
              fail("");
            }}
          >
            Back to edit
          </button>
        )}
        <button type="submit" key={String(review)} className="fb-primary" disabled={busy}>
          {busy
            ? (review ? "Posting…" : "Checking ledgers…")
            : review
              ? "Confirm & post"
              : "Review entry"}
        </button>
      </div>
    </form>
  );
}
function Profit({ books, money, request }) {
  const [lines, set] = useState(books.lines);
  const [range, label] = useState("All dates");
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  async function apply(e) {
    e.preventDefault();
    const values = new FormData(e.currentTarget);
    const from = values.get("from"),
      to = values.get("to");
    if (!from || !to || from > to) return fail("Choose a valid start and end date.");
    wait(true);
    fail("");
    try {
      const result = await request("/company?from=" + from + "&to=" + to);
      set(result.lines);
      label(from + " – " + to);
    } catch (err) {
      fail(err.message);
    } finally {
      wait(false);
    }
  }
  const sum = (type) => lines.filter((l) => l.type === type).reduce((n, l) => n + BigInt(l.amount), 0n);
  const revenue = sum("REVENUE"),
    expense = sum("EXPENSE");
  return (
    <>
      <h2>Profit &amp; loss</h2>
      <form className="fb-actions" onSubmit={apply}>
        <label>
          From
          <input name="from" required type="date" />
        </label>
        <label>
          To
          <input name="to" required type="date" />
        </label>
        <button disabled={busy}>Apply dates</button>
        <button
          type="reset"
          disabled={busy}
          onClick={() => {
            set(books.lines);
            label("All dates");
            fail("");
          }}
        >
          All dates
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
      <p>{range} · Posting dates in India · Capital and transfers excluded</p>
      <div className="fc-grid">
        {[
          ["Income", revenue],
          ["Expenses", expense],
          ["Net profit / loss", revenue - expense],
        ].map(([name, v]) => (
          <div className="fc-stat" key={name}>
            {name}
            <strong>{money(v)}</strong>
          </div>
        ))}
      </div>
      {lines
        .filter((l) => BigInt(l.amount) !== 0n)
        .map((l) => (
          <div className="fb-row" key={l.code}>
            <span>
              {l.code} · {l.name}
            </span>
            <strong>{money(l.amount)}</strong>
          </div>
        ))}
    </>
  );
}
export function CompanyBooks(props) {
  const { books, tab, switchTab, money } = props;
  const pending = usePendingTransaction(books.id);
  const capital = books.people.reduce((n, p) => n + BigInt(p.posted), 0n);
  return (
    <section className="fb-box">
      <small>{books.name} · COMPANY BOOKS</small>
      {tab === "overview" && (
        <>
          <div className="fb-row">
            <h2>Funds on the books</h2>
            <button className="fb-primary" onClick={() => switchTab("entries")}>
              + Record entry
            </button>
          </div>
          <div className="fc-grid">
            {[
              ["Cash in hand", books.cash],
              ["Bank", books.bank],
              ["Net contributor deposits", capital],
            ].map(([k, v]) => (
              <div key={k} className="fc-stat">
                {k}
                <strong>{money(v)}</strong>
              </div>
            ))}
          </div>
          <p>
            These balances reflect journal entries. Reconcile them with actual cash and bank statements.
          </p>
        </>
      )}
      {tab === "entries" &&
        (books.active || pending
          ? <Entry key={books.id} {...props} />
          : <p>Posting requires an approved, active company.</p>)}
      {tab === "capital" && (
        <>
          <h2>Contributor capital</h2>
          <p>
            My Company records are independent of deposits and withdrawals. Only recorded payments affect
            the ledger.
          </p>
          {books.people.map((p) => (
            <div className="fb-row" key={p.id}>
              <strong>
                {p.name} · …{p.id.slice(-6)}
              </strong>
              <span>Register · {money(p.registered)}</span>
              <strong>Net posted · {money(p.posted)}</strong>
              <button onClick={() => props.history(p.id)}>History</button>
            </div>
          ))}
          {!books.people.length && <p>No contributors in My Company.</p>}
          <div className="fb-row">
            <strong>Total net posted · {money(capital)}</strong>
            <button onClick={() => props.history("")}>View journal history</button>
          </div>
        </>
      )}
      {tab === "profit" && <Profit {...props} />}
    </section>
  );
}
export function JournalTools({ entry: j, books, posted, request, money }) {
  const [busy, wait] = useState(false);
  const [reason, set] = useState("");
  const [editing, edit] = useState(false);
  const [error, fail] = useState("");
  const lock = useRef(false);
  async function run(reverse) {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    fail("");
    try {
      if (reverse) {
        const body = new Blob([JSON.stringify({ companyId: books.id, id: j._id, reason })], {
          type: "application/json",
        });
        posted(await request("/company/reverse", "POST", undefined, body));
      } else {
        const file = await request("/company/" + j._id + "/proof");
        const url = URL.createObjectURL(file);
        const a = document.createElement("a");
        a.href = url;
        a.download = j.reference.replaceAll("/", "-") + ".pdf";
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      }
    } catch (err) {
      fail(err.message);
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  const person = books.people.find((p) => p.id === j.contributorId);
  return (
    <div className="fb-box">
      <p>
        {person && person.name + " · "}Posted by …{j.postedBy.slice(-6)} ·{" "}
        {money(j.lines.reduce((sum,line)=>sum+BigInt(line.debitPaise),0n))}
      </p>
      {j.capitalAllocations?.length>0&&<ul>{j.capitalAllocations.map(a=><li key={String(a.contributorId)}>{books.people.find(p=>p.id===String(a.contributorId))?.name||"Contributor "+String(a.contributorId).slice(-6)} · {money(a.paise)}{j.source==="REVERSAL"?" reversed":""}</li>)}</ul>}
      <div className="fb-actions">
        {j.source==="PURCHASE"&&<p>Purchase correction requires the dedicated supplier return workflow. Generic reversal is disabled.</p>}
        {j.source==="PURCHASE_RETURN"&&<p>Purchase return correction requires a dedicated stock and supplier correction workflow. Generic reversal is disabled.</p>}
        {j.source==="SUPPLIER_PAYMENT"&&<p>Supplier payment reversal requires a dedicated allocation correction workflow. Generic reversal is disabled.</p>}
        {j.hasProof && (
          <button disabled={busy} onClick={() => run(false)}>
            Download proof
          </button>
        )}
        {!j.reversalOf && !j.reversedBy && books.active && !editing && !["PURCHASE","SUPPLIER_PAYMENT","PURCHASE_RETURN"].includes(j.source) && (j.source!=="OPENING_BALANCE" || books.openingBalance?.journalId===String(j._id)) && (
          <button disabled={busy} onClick={() => edit(true)}>
            Reverse entry
          </button>
        )}
        {editing && (
          <>
            <label>
              Reason for reversing {j.reference}
              <input value={reason} maxLength={250} onChange={(e) => set(e.target.value)} />
            </label>
            <button disabled={busy} onClick={() => edit(false)}>
              Cancel
            </button>
            <button disabled={busy || reason.trim().length < 5} onClick={() => run(true)}>
              Confirm reversal
            </button>
          </>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
