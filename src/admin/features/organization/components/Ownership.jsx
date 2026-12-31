import { useEffect, useRef, useState } from "react";
import { getOwnership, saveOwner, downloadAgreement } from "../services/organizationApi";
import "../styles/Ownership.css";

const roles = ["Founder", "Co-founder", "Director", "Investor", "Shareholder", "Partner"];
const colors = ["#087552", "#4264a3", "#bf6618", "#8153a4", "#087886", "#a53855"];
const money = (n) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: n % 100 ? 2 : 0,
  }).format(n / 100);
const pct = (n) => n / 100 + "%";
const decimal = (n) => Math.floor(n / 100) + "." + String(n % 100).padStart(2, "0");
function units(value) {
  const [left, right = ""] = value.split(".");
  const n = Number(left + right.padEnd(2, "0"));
  return /^\d+(\.\d{1,2})?$/.test(value) && Number.isSafeInteger(n) ? n : null;
}
function Editor({ reg, person: p, companyId, onClose, onSaved, onLogout }) {
  const initial = {
    name: p?.name || "",
    phone: p?.phone || "",
    email: p?.email || "",
    roles: p?.roles || [],
    joined: p?.joined || "",
    responsibilities: p?.responsibilities || "",
    investment: decimal(p?.paise || 0),
    stake: decimal(p?.bps || 0),
  };
  const [v, set] = useState(initial);
  const [pdf, attach] = useState(null);
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const ref = useRef(null),
    lock = useRef(false);
  const available = 10000 - reg.bps + (p?.bps || 0);
  const bps = units(v.stake);
  useEffect(() => {
    const node = ref.current;
    node.showModal();
    return () => node.close();
  }, []);
  function bind(k) {
    return { value: v[k], onChange: (e) => set({ ...v, [k]: e.target.value }) };
  }
  function cancel() {
    if (lock.current) return;
    if (
      (pdf || JSON.stringify(v) !== JSON.stringify(initial)) &&
      !window.confirm("Discard unsaved changes?")
    )
      return;
    onClose();
  }
  async function submit(e) {
    e.preventDefault();
    if (lock.current) return;
    const { investment, stake, ...details } = v;
    const paise = units(investment);
    if (!details.name.trim() || !v.roles.length)
      return fail("Enter a name and choose at least one designation.");
    if (paise === null || units(stake) === null)
      return fail("Enter non-negative amounts with up to two decimal places.");
    if (bps > available) return fail("Maximum available ownership is " + pct(available) + ".");
    if (pdf && (!pdf.size || pdf.size > 5242880)) return fail("Use a non-empty PDF up to 5 MB.");
    if (
      pdf &&
      p?.hasFile &&
      !window.confirm("Replace the saved agreement? The previous PDF will be removed.")
    )
      return;
    lock.current = true;
    wait(true);
    fail("");
    try {
      const response = await saveOwner(
        { ...details, id: p?.id || "", version: reg.version, companyId, bps, paise },
        pdf,
      );
      onSaved(response.record);
    } catch (err) {
      if ([401, 403].includes(err.status)) return onLogout?.("Please sign in again.");
      fail(err.status ? err.message : "Save not confirmed. Close and refresh before retrying.");
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  return (
    <dialog
      ref={ref}
      aria-labelledby="owner-title"
      onCancel={(e) => {
        e.preventDefault();
        cancel();
      }}
    >
      <form autoComplete="off" onSubmit={submit}>
        <header>
          <small>MY COMPANY · OWNERSHIP</small>
          <h2 id="owner-title">{p ? "Edit person" : "Add founder or director"}</h2>
        </header>
        <div className="own-scroll">
          <p>This internal record grants no login access. It does not issue shares or transfer funds.</p>
          <fieldset disabled={busy}>
            <label className="own-wide">
              Full name *<input required maxLength={120} {...bind("name")} />
            </label>
            <div className="own-wide" role="group" aria-label="Designations">
              Designations · select one or more
              <div className="own-roles">
                {roles.map((r) => (
                  <label key={r}>
                    <input
                      type="checkbox"
                      checked={v.roles.includes(r)}
                      onChange={(e) =>
                        set({
                          ...v,
                          roles: e.target.checked ? [...v.roles, r] : v.roles.filter((x) => x !== r),
                        })
                      }
                    />
                    {r}
                  </label>
                ))}
              </div>
            </div>
            <label>
              Mobile
              <input type="tel" maxLength={10} placeholder="10 digits" {...bind("phone")} />
            </label>
            <label>
              Email
              <input type="email" maxLength={254} {...bind("email")} />
            </label>
            <label>
              Investment (₹) *
              <input required inputMode="decimal" maxLength={17} {...bind("investment")} />
            </label>
            <label>
              Ownership (%) *<input required inputMode="decimal" maxLength={6} {...bind("stake")} />
            </label>
            <p className="own-wide" aria-live="polite">
              Available for this person · {pct(available)}{" "}
              {bps !== null &&
                (bps > available
                  ? " · Exceeds limit"
                  : " · " + pct(available - bps) + " remaining after save")}
            </p>
            <label>
              Joining date
              <input type="date" {...bind("joined")} />
            </label>
            <label>
              Responsibilities
              <input
                maxLength={500}
                placeholder="Technology, operations…"
                {...bind("responsibilities")}
              />
            </label>
            <label className="own-wide">
              {p?.hasFile ? "Replace agreement (optional)" : "Agreement (optional)"}
              <input
                type="file"
                accept=".pdf,application/pdf"
                onChange={(e) => attach(e.target.files[0] || null)}
              />
            </label>
          </fieldset>
          <p>Trusted PDF only, up to 5 MB. Leave blank to keep the existing document.</p>
        </div>
        {error && <p role="alert">{error}</p>}
        <footer>
          <button type="button" disabled={busy} onClick={cancel}>
            Cancel
          </button>
          <button type="submit" disabled={busy} className="own-primary">
            {busy ? "Saving…" : p ? "Save changes" : "Save person"}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
export default function Ownership({ companyId, onLogout, refresh }) {
  const [data, update] = useState(null);
  const [error, fail] = useState("");
  const [editor, edit] = useState(null);
  const [reload, retry] = useState(0);
  const [notice, say] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const c = new AbortController();
    getOwnership(c.signal)
      .then((reg) => {
        if (c.signal.aborted) return;
        if (reg.companyId !== companyId) throw Error("Company changed. Refresh this page.");
        update(reg);
        fail("");
      })
      .catch((err) => {
        if (c.signal.aborted) return;
        if ([401, 403].includes(err.status)) return onLogout?.("Please sign in again.");
        fail(err.message || "Could not load ownership.");
      });
    return () => c.abort();
  }, [companyId, onLogout, refresh, reload]);
  async function getFile(id) {
    setBusy(true);
    say("");
    try {
      await downloadAgreement(id);
    } catch (err) {
      if ([401, 403].includes(err.status)) return onLogout?.("Please sign in again.");
      say("Could not download agreement. Please retry.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="og-own" aria-label="Company ownership">
      <div className="own-line">
        <div>
          <small>MY COMPANY</small>
          <h2>Ownership &amp; directors</h2>
        </div>
        <button
          className="own-primary"
          type="button"
          disabled={!data || !!error}
          onClick={() => edit({ reg: data })}
        >
          + Add founder / director
        </button>
      </div>
      {error ? (
        <p role="alert">
          {error}{" "}
          <button type="button" onClick={() => retry((n) => n + 1)}>
            Retry
          </button>
        </p>
      ) : !data ? (
        <p>Loading ownership…</p>
      ) : (
        <>
          <div className="own-stats">
            {[
              ["People", data.people.length],
              ["Total investment", money(data.paise)],
              ["Allocated", pct(data.bps)],
              ["Unallocated", pct(10000 - data.bps)],
            ].map(([k, v]) => (
              <div key={k}>
                {k}
                <strong>{v}</strong>
              </div>
            ))}
          </div>
          <div className="own-meter" aria-hidden="true">
            {data.people.map((p, i) => (
              <span key={p.id} style={{ width: pct(p.bps), background: colors[i % colors.length] }} />
            ))}
          </div>
          <p>
            Internal register only. Investment and ownership are recorded independently. Dashboard access
            is managed separately.
          </p>
          {notice && <p role="status">{notice}</p>}
          {data.people.map((p, i) => (
            <div className="own-person" key={p.id}>
              <div>
                <strong>
                  <i style={{ background: colors[i % colors.length] }} />
                  {p.name}
                </strong>
                <p>{p.roles.join(" · ")}</p>
                {p.responsibilities && <p>{p.responsibilities}</p>}
                {p.joined && <p>Joined {p.joined}</p>}
              </div>
              <div>
                <strong>{money(p.paise)}</strong>
                <p>{pct(p.bps)} ownership</p>
              </div>
              <div>
                {p.hasFile && (
                  <button type="button" disabled={busy} onClick={() => getFile(p.id)}>
                    Download agreement
                  </button>
                )}
                <button type="button" onClick={() => edit({ reg: data, person: p })}>
                  Edit
                </button>
              </div>
            </div>
          ))}
          {data.history.length > 0 && (
            <details>
              <summary>Change history · latest {data.history.length}</summary>
              {data.history.map((e, i) => (
                <div key={data.version - i} className="own-event">
                  <strong>
                    {e.name} · {e.created ? "Added" : "Updated"}
                  </strong>
                  <p>
                    {pct(e.beforeBps)} → {pct(e.bps)} · {money(e.beforePaise)} → {money(e.paise)}
                  </p>
                  <p>
                    {e.changed
                      .map(
                        (k) =>
                          ({ bps: "ownership", paise: "investment", roles: "designations" })[k] || k,
                      )
                      .join(", ")}
                  </p>
                  <p>
                    {new Date(e.at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST · Super
                    Admin …{e.actor.slice(-6)}
                  </p>
                </div>
              ))}
            </details>
          )}
        </>
      )}
      {editor && (
        <Editor
          {...editor}
          companyId={companyId}
          onLogout={onLogout}
          onClose={() => edit(null)}
          onSaved={(reg) => {
            edit(null);
            update(reg);
            say("Ownership register saved.");
          }}
        />
      )}
    </section>
  );
}
