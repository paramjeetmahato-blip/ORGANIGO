import { useEffect, useRef, useState } from "react";
import { loadCompliance, saveCompliance, downloadCompliance } from "../services/organizationApi";
import "../styles/ComplianceCentre.css";

const guides = [
  [
    "company",
    "Company registration",
    "MCA",
    "Proposed names, incorporation documents, office proof and director details. Choose the filing for your entity type.",
    "https://www.mca.gov.in/",
    "https://www.mca.gov.in/",
    "MCA Services → Master Data",
  ],
  [
    "trademark",
    "Trademark",
    "IP India",
    "Mark, applicant details, goods or services and classes. Gather use evidence if claiming prior use.",
    "https://www.ipindia.gov.in/pages/e-services",
    "https://tmrsearch.ipindia.gov.in/estatus",
    "Trade Marks → Application status",
  ],
  [
    "food",
    "FSSAI",
    "FoSCoS",
    "Premises proof, applicant details and food activities. Check the document list for each activity and location.",
    "https://foscos.fssai.gov.in/public/fbo/open-eligibility/N",
    "https://foscos.fssai.gov.in/",
    "Search FBO or Track application",
  ],
  [
    "gst",
    "GST registration",
    "GST Portal",
    "PAN, business constitution, signatory and place of business documents. Select the applicable taxpayer category.",
    "https://www.gst.gov.in/",
    "https://www.gst.gov.in/",
    "Search Taxpayer or Track Application Status",
  ],
  [
    "trade",
    "Trade licence",
    "Jharkhand municipal services",
    "Local authority, premises details, business activity and occupancy proof. Confirm the municipality covers your address.",
    "https://municipalservices.jharkhand.gov.in/TradeCitizen/index",
    "https://municipalservices.jharkhand.gov.in/Citizen/index",
    "Municipal licence services",
  ],
  [
    "udyam",
    "Udyam",
    "Ministry of MSME",
    "Enterprise details, Aadhaar, PAN and GSTIN where applicable. Enter identity details only on the official portal.",
    "https://udyamregistration.gov.in/",
    "https://udyamregistration.gov.in/Udyam_Verify.aspx",
    "Verify Udyam registration",
  ],
];
const states = {
  planned: "Not applied",
  submitted: "Submitted",
  action: "Action required",
  issued: "Issued",
  rejected: "Rejected",
  inactive: "Expired / inactive",
  na: "Not applicable",
};
const istDay = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" }).format(new Date());
const dateLabel = (s) =>
  new Date(s + "T00:00:00Z").toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
function days(r, today) {
  return r.due ? (Date.parse(r.due) - Date.parse(today)) / 86400000 : Infinity;
}
function attention(r, today) {
  return days(r, today) <= 30 || ["action", "inactive", "rejected"].includes(r.status);
}
function Links({ guide }) {
  const [, , portal, docs, apply, check, hint] = guide;
  return (
    <div className="lc-guide">
      <p>
        <strong>Prepare for {portal}</strong> · {docs}
      </p>
      <p>Confirm the full requirements on the portal. To check status, use {hint}.</p>
      <div>
        <a href={apply} target="_blank" rel="noopener noreferrer">
          Apply on portal ↗
        </a>
        <a href={check} target="_blank" rel="noopener noreferrer">
          Check status ↗
        </a>
      </div>
    </div>
  );
}
function Editor({ guide, record, onSave, onClose, onLogout }) {
  const blank = {
    kind: guide[0],
    id: "",
    version: 0,
    label: "",
    status: "planned",
    reference: "",
    number: "",
    due: "",
  };
  const initial = Object.fromEntries(Object.keys(blank).map((k) => [k, record?.[k] ?? blank[k]]));
  const [v, set] = useState(initial);
  const [pdf, file] = useState(null);
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  const modal = useRef(null);
  const lock = useRef(false);
  useEffect(() => {
    const node = modal.current;
    node.showModal();
    return () => node.close();
  }, []);
  function cancel() {
    if (
      !lock.current &&
      ((!pdf && JSON.stringify(v) === JSON.stringify(initial)) ||
        window.confirm("Discard unsaved changes?"))
    )
      onClose();
  }
  function bind(k) {
    return { value: v[k], onChange: (e) => set({ ...v, [k]: e.target.value }) };
  }
  async function submit(e) {
    e.preventDefault();
    if (lock.current) return;
    if (pdf && (pdf.size > 5242880 || !pdf.size)) return fail("Choose a non-empty PDF up to 5 MB.");
    if (
      pdf &&
      record?.hasFile &&
      !window.confirm("Replace the existing certificate? The previous PDF will no longer be available.")
    )
      return;
    lock.current = true;
    wait(true);
    fail("");
    try {
      const result = await saveCompliance(v, pdf);
      onSave(result.record);
    } catch (err) {
      if ([401, 403].includes(err.status)) return onLogout?.("Please sign in again.");
      fail(err.status ? err.message : "Could not confirm save. Close and refresh before retrying.");
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  return (
    <dialog
      ref={modal}
      aria-labelledby="lc-title"
      onCancel={(e) => {
        e.preventDefault();
        cancel();
      }}
    >
      <form onSubmit={submit} autoComplete="off">
        <header>
          <small>{record ? "EDIT RECORD" : "NEW RECORD"}</small>
          <h2 id="lc-title">{guide[1]}</h2>
        </header>
        <div className="lc-scroll">
          <fieldset disabled={busy}>
            <label className="lc-wide">
              Record name *
              <input
                required
                maxLength={100}
                placeholder="Business, mark, store or kitchen name"
                {...bind("label")}
              />
            </label>
            <label>
              Reported status
              <select {...bind("status")}>
                {Object.entries(states).map(([k, s]) => (
                  <option key={k} value={k}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Follow-up or renewal date
              <input type="date" {...bind("due")} />
            </label>
            <label>
              Application reference{v.status === "submitted" ? " *" : ""}
              <input required={v.status === "submitted"} maxLength={80} {...bind("reference")} />
            </label>
            <label>
              Licence / registration no.{v.status === "issued" ? " *" : ""}
              <input required={v.status === "issued"} maxLength={80} {...bind("number")} />
            </label>
            <label className="lc-wide">
              {record?.hasFile ? "Replace certificate (optional)" : "Attach certificate (optional)"}
              <input
                type="file"
                accept=".pdf,application/pdf"
                onChange={(e) => file(e.target.files[0] || null)}
              />
            </label>
          </fieldset>
          <p>
            Trusted PDFs only, up to 5 MB. Leave empty to keep a saved PDF. Do not enter passwords or
            OTPs.
          </p>
          <p>
            Follow-ups appear here 30 days ahead (IST). Saving updates this register only. No government
            filing or company billing change is made.
          </p>
          <Links guide={guide} />
        </div>
        {error && <p role="alert">{error}</p>}
        <footer>
          <button type="button" disabled={busy} onClick={cancel}>
            Cancel
          </button>
          <button disabled={busy} className="lc-main" type="submit">
            {busy ? "Saving…" : "Save record"}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
export default function ComplianceCentre({ onLogout, refresh }) {
  const [rows, setRows] = useState([]);
  const [loading, load] = useState(true);
  const [error, fail] = useState("");
  const [notice, say] = useState("");
  const [editor, edit] = useState(null);
  const [retry, reload] = useState(0);
  const [today, tick] = useState(istDay);
  const [filter, filterBy] = useState(false);
  const [query, search] = useState("");
  const [downloading, download] = useState("");

  const request = useRef(null);
  useEffect(() => {
    const timer = setInterval(() => tick(istDay()), 60000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    const c = new AbortController();
    request.current = c;
    loadCompliance(c.signal)
      .then((data) => {
        if (c.signal.aborted) return;
        setRows(data.records);
        fail("");
        load(false);
      })
      .catch((err) => {
        if (c.signal.aborted) return;
        if ([401, 403].includes(err.status)) return onLogout?.("Please sign in again.");
        fail(err.message || "Unable to load compliance records.");
        load(false);
      });
    return () => c.abort();
  }, [refresh, retry, onLogout]);
  const urgent = rows.filter((r) => attention(r, today));
  const shown = (filter ? urgent : rows).filter((r) =>
    [r.label, r.number, r.reference, ...guides.find((g) => g[0] === r.kind).slice(1, 3)].some((v) =>
      v.toLowerCase().includes(query.trim().toLowerCase()),
    ),
  );
  const categories = guides.filter(
    ([kind, name, portal]) =>
      shown.some((r) => r.kind === kind) ||
      (!filter && (name + " " + portal).toLowerCase().includes(query.trim().toLowerCase())),
  );
  async function getFile(r) {
    download(r.id);
    say("");
    try {
      await downloadCompliance(r.id);
    } catch (err) {
      if ([401, 403].includes(err.status)) return onLogout?.("Please sign in again.");
      say(err.status ? err.message : "Download failed. Try again.");
    } finally {
      download("");
    }
  }
  return (
    <details className="og-legal">
      <summary>
        <svg
          width="24"
          height="24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path d="M5 3h10l4 4v14H5zM14 3v5h5M8 14l3 3 5-6" />
        </svg>
        <span>Legal &amp; Compliance Centre</span>
        <strong className={urgent.length ? "lc-warn" : ""}>
          {loading
            ? "Loading…"
            : error
              ? "Check connection"
              : rows.length + " records · " + urgent.length + " need attention"}
        </strong>
      </summary>
      <div className="lc-content">
        <p>
          Company records · Manually reported, not government verified. Check each official portal before
          changing a status.
        </p>
        {error && <p role="alert">{error}</p>}
        <div className="lc-tools">
          <input
            aria-label="Search compliance"
            type="search"
            placeholder="Search licence, business or reference"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <button type="button" aria-pressed={filter} onClick={() => filterBy(!filter)}>
            Needs attention ({urgent.length})
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => {
              load(true);
              say("");
              reload((n) => n + 1);
            }}
          >
            Reload
          </button>
        </div>
        {notice && <p role="status">{notice}</p>}
        {!categories.length && (
          <p>
            No matching records.{" "}
            <button
              onClick={() => {
                filterBy(false);
                search("");
              }}
            >
              Show all
            </button>
          </p>
        )}
        {categories.map((g) => {
          const matches = shown
            .filter((r) => r.kind === g[0])
            .sort((a, b) => days(a, today) - days(b, today));
          return (
            <article key={g[0]}>
              <div className="lc-line">
                <div>
                  <h3>{g[1]}</h3>
                  <small>{g[2]}</small>
                </div>
                <button
                  type="button"
                  disabled={loading || !!error}
                  aria-label={"Add " + g[1]}
                  onClick={() => edit({ guide: g })}
                >
                  + Add record
                </button>
              </div>
              <details>
                <summary>Documents &amp; official links</summary>
                <Links guide={g} />
              </details>
              {!matches.length && !loading && !error && (
                <p>{query ? "No matching records" : "No record added"}</p>
              )}
              {!error &&
                matches.map((r) => {
                  const d = days(r, today);
                  return (
                    <div className="lc-row" key={r.id}>
                      <div>
                        <strong>{r.label}</strong>
                        <p>
                          {r.number || r.reference
                            ? "•••• " + (r.number || r.reference).slice(-4)
                            : "No reference"}
                        </p>
                      </div>
                      <div>
                        <span className={attention(r, today) ? "lc-warn" : ""}>{states[r.status]}</span>
                        <p>
                          {r.due
                            ? (d < 0
                                ? "Overdue"
                                : d === 0
                                  ? "Due today"
                                  : d <= 30
                                    ? "Due in " + d + " days"
                                    : "Follow-up") +
                              " · " +
                              dateLabel(r.due)
                            : "No reminder set"}
                        </p>
                      </div>
                      <div>
                        {r.hasFile && (
                          <button type="button" disabled={!!downloading} onClick={() => getFile(r)}>
                            {downloading === r.id ? "Downloading…" : "Download PDF"}
                          </button>
                        )}
                        <button type="button" onClick={() => edit({ guide: g, record: r })}>
                          Edit
                        </button>
                      </div>
                    </div>
                  );
                })}
            </article>
          );
        })}
      </div>
      {editor && (
        <Editor
          {...editor}
          onLogout={onLogout}
          onClose={() => edit(null)}
          onSave={(r) => {
            request.current?.abort();
            edit(null);
            load(false);
            fail("");
            filterBy(false);
            search("");
            setRows((old) => [r, ...old.filter((item) => item.id !== r.id)]);
            say("Record saved in " + editor.guide[1] + ".");
            reload((n) => n + 1);
          }}
        />
      )}
    </details>
  );
}
