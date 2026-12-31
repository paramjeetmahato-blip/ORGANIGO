import { useEffect, useRef, useState } from "react";
import { getCompanySetup, saveCompanySetup } from "../services/organizationApi";
import "../styles/CompanySetup.css";

const fields = [
  ["businessName", "Business name", 150],
  ["legalName", "Legal name", 200],
  ["phone", "Business mobile", 10],
  ["email", "Business email", 254],
  ["addressLine", "Registered address", 300],
  ["city", "City", 100],
  ["district", "District", 100],
  ["state", "State", 100],
  ["pincode", "PIN code", 6],
];
const types = [
  "GROCERY",
  "SUPERMARKET",
  "MALL",
  "FRUIT_VEGETABLE",
  "DAIRY",
  "BAKERY",
  "RESTAURANT",
  "OTHER",
];
const confidential = [
  ["gstin", "GSTIN", 15],
  ["pan", "PAN", 10],
  ["fssai", "FSSAI number", 14],
  ["account", "Bank account number", 24],
  ["ifsc", "IFSC", 11],
];
const proofs = {
  registration: "Business registration",
  tax: "Tax registration",
  food: "Food licence",
  bank: "Bank proof",
};
function formData(data) {
  const p = data.profile || {};
  return {
    ...p,
    ...p.address,
    businessType: p.businessType || "GROCERY",
    invoicePrefix: data.invoicePrefix,
    documents: data.documents || { registration: false, tax: false, food: false, bank: false },
  };
}
function payload(data, values, action) {
  const profile = { businessType: values.businessType, address: { country: "India" } };
  for (const [i, [k]] of fields.entries()) {
    (i < 4 ? profile : profile.address)[k] = (values[k] || "").trim();
  }
  const privateFields = {};
  for (const [k] of confidential) {
    if (values[k]?.trim()) privateFields[k] = values[k].trim().toUpperCase();
  }
  return {
    action,
    version: data.version,
    documents: values.documents,
    invoicePrefix: values.invoicePrefix.trim().toUpperCase(),
    privateFields,
    ...(action === "settings" ? {} : { profile }),
  };
}

export default function CompanySetup({ organizations, onCreated, onLogout, refresh, onIdentity }) {
  const [data, setData] = useState(null);
  const [editing, setEditing] = useState(false);
  const [values, setValues] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [retry, setRetry] = useState(0);
  const lock = useRef(false);
  useEffect(() => {
    if (editing) return;
    const c = new AbortController();
    getCompanySetup(c.signal)
      .then((row) => {
        if (!c.signal.aborted) {
          setData(row);
          onIdentity(row.organizationId || "");
          setError("");
        }
      })
      .catch((e) => {
        if (c.signal.aborted) return;
        if ([401, 403].includes(e.status)) return onLogout?.("Please sign in again.");
        setData(null);
        onIdentity(null);
        setError(e.message || "Could not load company.");
      });
    return () => c.abort();
  }, [refresh, retry, onLogout, editing, onIdentity]);

  const org = organizations.find((o) => o._id === data?.organizationId);
  const created = Boolean(data?.organizationId);
  const set = (k, v) => setValues((old) => ({ ...old, [k]: v }));
  const [step, go] = useState(0);
  const [invalid, mark] = useState("");
  const dialog = useRef(null);
  const body = useRef(null);
  const opener = useRef(null);
  const start = created ? 2 : 0;
  const steps = ["Business", "Address", "Billing", "Review"];
  useEffect(() => {
    if (!editing) return;
    const modal = dialog.current;
    const focusTarget = opener.current;
    modal.showModal();
    return () => {
      modal.close();
      focusTarget?.focus();
    };
  }, [editing]);
  useEffect(() => {
    if (!editing) return;
    if (
      !error &&
      body.current.contains(document.activeElement) &&
      document.activeElement.tagName === "INPUT"
    )
      return;
    body.current.scrollTop = 0;
    const target =
      body.current.querySelector("[aria-invalid=true]") ||
      body.current.querySelector("[role=alert]") ||
      body.current.querySelector("h3");
    target?.focus();
  }, [editing, step, invalid, error]);

  function jump(n) {
    if (lock.current) return;
    setError("");
    mark("");
    go(n);
  }
  function close() {
    setValues({});
    setEditing(false);
    setError("");
    mark("");
  }
  function cancel() {
    if (lock.current) return;
    if (
      JSON.stringify(values) !== JSON.stringify(formData(data)) &&
      !window.confirm("Discard unsaved changes? Your last saved version will be kept.")
    )
      return;
    close();
  }
  function check(action, onlyStep) {
    const v = (k) => values[k]?.trim() || "";
    const rules = [
      [0, "businessName", !!v("businessName"), "Enter your business name."],
      [
        0,
        "phone",
        (!v("phone") && action === "draft") || /^[6-9]\d{9}$/.test(v("phone")),
        "Enter a 10-digit Indian mobile number.",
      ],
      [
        0,
        "email",
        !v("email") || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v("email")),
        "Check the email address.",
      ],
      ...fields
        .slice(4)
        .map(([k, label]) => [1, k, action === "draft" || !!v(k), label + " is required."]),
      [1, "pincode", !v("pincode") || /^[1-9]\d{5}$/.test(v("pincode")), "Use a 6-digit PIN code."],
      [
        2,
        "invoicePrefix",
        /^[A-Z][A-Z0-9-]{0,11}$/.test(v("invoicePrefix")),
        "Start with a letter. Use letters, digits and hyphens only.",
      ],
      [
        2,
        "gstin",
        !v("gstin") || /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/.test(v("gstin")),
        "Check the 15-character GSTIN.",
      ],
      [2, "pan", !v("pan") || /^[A-Z]{5}\d{4}[A-Z]$/.test(v("pan")), "Check the 10-character PAN."],
      [
        2,
        "pan",
        !v("pan") || !v("gstin") || v("gstin").slice(2, 12) === v("pan"),
        "GSTIN and PAN do not match.",
      ],
      [2, "fssai", !v("fssai") || /^\d{14}$/.test(v("fssai")), "Use 14 digits for FSSAI."],
      [
        2,
        "account",
        !v("account") || /^\d{6,24}$/.test(v("account")),
        "Use 6–24 digits for the account number.",
      ],
      [
        2,
        "ifsc",
        !v("ifsc") || /^[A-Z]{4}0[A-Z0-9]{6}$/.test(v("ifsc")),
        "Check the 11-character IFSC.",
      ],
    ];
    const has = (k) => Boolean(v(k) || data.masks[k]);
    if (action !== "draft" && has("account") !== has("ifsc"))
      rules.push([
        2,
        has("account") ? "ifsc" : "account",
        false,
        "Provide both account number and IFSC.",
      ]);
    const problem = rules.find(
      ([n, , ok]) => n >= start && (onlyStep === undefined || n === onlyStep) && !ok,
    );
    if (!problem) return true;
    go(problem[0]);
    mark(problem[1]);
    setError(problem[3]);
    return false;
  }
  function next() {
    if (!lock.current && check("next", step)) jump(step + 1);
  }
  async function save(action) {
    if (lock.current || !check(action)) return;
    lock.current = true;
    setBusy(true);
    setError("");
    mark("");
    try {
      const result = await saveCompanySetup(payload(data, values, action));
      setData(result);
      onIdentity(result.organizationId || "");
      close();
      setNotice(
        action === "create"
          ? "Company created. Review the approval status under My Company."
          : created
            ? "Company settings saved."
            : "Draft saved. You can finish it later.",
      );
      if (action === "create") onCreated();
    } catch (err) {
      if ([401, 403].includes(err.status)) return onLogout?.("Please sign in again.");
      setError(err.message || "Save failed. Refresh to check before retrying.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function input([k, label, max], privateField = false) {
    const required = !privateField && !["legalName", "email"].includes(k);
    return (
      <label key={k} className={["businessName", "addressLine"].includes(k) ? "oc-wide" : ""}>
        <span>
          {label}
          {required && <b aria-hidden="true"> *</b>}
        </span>
        <input
          maxLength={max}
          value={values[k] || ""}
          disabled={privateField && !data.secureFieldsEnabled}
          type={k === "email" ? "email" : k === "phone" ? "tel" : "text"}
          inputMode={["account", "phone", "pincode", "fssai"].includes(k) ? "numeric" : undefined}
          placeholder={
            privateField
              ? data.masks[k] || "Optional"
              : {
                  phone: "10 digits",
                  pincode: "6 digits",
                  addressLine: "Building, street and locality",
                }[k]
          }
          aria-required={required}
          aria-invalid={invalid === k}
          aria-describedby={invalid === k ? "oc-error" : undefined}
          onChange={(e) => {
            set(
              k,
              privateField || k === "invoicePrefix" ? e.target.value.toUpperCase() : e.target.value,
            );
            if (invalid === k) {
              mark("");
              setError("");
            }
          }}
        />
      </label>
    );
  }
  const docs = Object.entries(proofs).filter(([k]) => values.documents?.[k]);
  const title = created
    ? org?.businessName || "Company settings"
    : data?.profile?.businessName || "Set up your company";
  const pretty = (s) =>
    s
      .toLowerCase()
      .replaceAll("_", " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());
  return (
    <section className="og-company" aria-label="Platform company">
      <div className="oc-banner">
        <svg
          width="46"
          height="46"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M3 21h18M5 21V5l9-3v19m0-13h5v13M8 8h3m-3 4h3m-3 9v-5h3v5" />
        </svg>
        <div>
          <small>MY COMPANY</small>
          {data && (
            <em>{created ? org?.approvalStatus || "Created" : data.version ? "Draft" : "Not set up"}</em>
          )}
          <h2>{data ? title : error ? "Company unavailable" : "Loading company…"}</h2>
          {data && (
            <p>
              {created
                ? "Use View details for your business profile and Company settings for billing."
                : data.version
                  ? "Last saved " +
                    new Date(data.updatedAt).toLocaleString("en-IN", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })
                  : "Start a draft with your business name. Add registration and banking details when ready."}
            </p>
          )}
        </div>
        {data ? (
          <button
            ref={opener}
            type="button"
            className="oc-primary"
            onClick={() => {
              setValues(formData(data));
              jump(start);
              setNotice("");
              setEditing(true);
            }}
          >
            {created ? "Company settings" : data.version ? "Continue draft" : "+ Set up company"}
          </button>
        ) : (
          error && (
            <button type="button" onClick={() => setRetry((n) => n + 1)}>
              Retry
            </button>
          )
        )}
      </div>
      {notice && <p role="status">{notice}</p>}
      {!editing && error && <p role="alert">{error}</p>}
      {editing && (
        <dialog
          ref={dialog}
          aria-labelledby="oc-title"
          onCancel={(e) => {
            e.preventDefault();
            cancel();
          }}
        >
          <form
            autoComplete="off"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              if (step < 3) next();
            }}
          >
            <div className="oc-top">
              <div className="oc-line">
                <small>
                  COMPANY {created ? "SETTINGS" : "SETUP"} · {step - start + 1} OF {4 - start}
                </small>
                <button type="button" aria-label="Close" disabled={busy} onClick={cancel}>
                  ×
                </button>
              </div>
              <h2 id="oc-title">{created ? title : "Set up your company"}</h2>
              <div className="oc-steps">
                {steps.map(
                  (s, i) =>
                    i >= start && (
                      <button
                        type="button"
                        key={s}
                        aria-label={"Step " + (i - start + 1) + " " + s}
                        disabled={busy || i > step}
                        aria-current={step === i ? "step" : undefined}
                        onClick={() => jump(i)}
                      >
                        {i < step ? "✓ " : null}
                        {s}
                      </button>
                    ),
                )}
              </div>
            </div>
            <div className="oc-body" ref={body}>
              <fieldset disabled={busy}>
                <h3 tabIndex={-1}>
                  {
                    [
                      "Business profile",
                      "Registered address",
                      "Registration & billing",
                      "Review your details",
                    ][step]
                  }
                </h3>
                {error && (
                  <p tabIndex={-1} id="oc-error" role="alert">
                    {error}
                  </p>
                )}
                {step === 0 && (
                  <>
                    <p>Only a business name is needed to start a draft. * Required to create.</p>
                    <div className="oc-grid">
                      {input(fields[0])}
                      {input(fields[1])}
                      <label>
                        Business type
                        <select
                          value={values.businessType}
                          onChange={(e) => set("businessType", e.target.value)}
                        >
                          {types.map((t) => (
                            <option key={t} value={t}>
                              {pretty(t)}
                            </option>
                          ))}
                        </select>
                      </label>
                      {input(fields[2])}
                      {input(fields[3])}
                    </div>
                  </>
                )}
                {step === 1 && (
                  <>
                    <p>Enter the registered office in India. * Required to create.</p>
                    <div className="oc-grid">{fields.slice(4).map((f) => input(f))}</div>
                  </>
                )}
                {step === 2 && (
                  <>
                    <p>
                      {data.secureFieldsEnabled
                        ? "Only the invoice prefix is required. Leave masked fields blank to keep saved values."
                        : "Registration and bank details are locked until secure storage is configured."}
                    </p>
                    <div className="oc-grid">
                      {input(["invoicePrefix", "Invoice prefix", 12])}
                      {confidential.map((f) => input(f, true))}
                    </div>
                    <h4>Document checklist · {docs.length}/4</h4>
                    <p>Mark documents held on file. This does not upload or verify them.</p>
                    <div className="oc-grid">
                      {Object.entries(proofs).map(([k, label]) => (
                        <label key={k} className="oc-check">
                          <input
                            type="checkbox"
                            checked={values.documents[k]}
                            onChange={(e) =>
                              set("documents", { ...values.documents, [k]: e.target.checked })
                            }
                          />
                          {label}
                        </label>
                      ))}
                    </div>
                  </>
                )}
                {step === 3 && (
                  <>
                    <p>
                      {created
                        ? "Review the changes before saving."
                        : "The company will be pending approval. It will stay inactive until approved."}
                    </p>
                    {steps.slice(start, 3).map((s, i) => {
                      const n = start + i;
                      const rows =
                        n === 0
                          ? [...fields.slice(0, 4), ["businessType", "Business type"]]
                          : n === 1
                            ? fields.slice(4)
                            : [["invoicePrefix", "Invoice prefix"], ...confidential];
                      return (
                        <div className="oc-review" key={s}>
                          <div className="oc-line">
                            <strong>{s}</strong>
                            <button type="button" aria-label={"Edit " + s} onClick={() => jump(n)}>
                              Edit
                            </button>
                          </div>
                          <dl>
                            {rows.map(([k, label]) => (
                              <div key={k}>
                                <dt>{label}</dt>
                                <dd>
                                  {confidential.some(([key]) => key === k)
                                    ? values[k]?.trim()
                                      ? "•••• " + values[k].trim().slice(-4)
                                      : data.masks[k] || "—"
                                    : k === "businessType"
                                      ? pretty(values[k])
                                      : values[k]?.trim() || "—"}
                                </dd>
                              </div>
                            ))}
                            {n === 2 && (
                              <div>
                                <dt>On file</dt>
                                <dd>{docs.map(([, label]) => label).join(", ") || "None marked"}</dd>
                              </div>
                            )}
                          </dl>
                        </div>
                      );
                    })}
                  </>
                )}
              </fieldset>
            </div>
            <div className="oc-footer">
              <button
                type="button"
                disabled={busy}
                onClick={() => (step === start ? cancel() : jump(step - 1))}
              >
                {step === start ? "Cancel" : "Back"}
              </button>
              {!created && (
                <button type="button" disabled={busy} onClick={() => save("draft")}>
                  Save draft
                </button>
              )}
              {step < 3 ? (
                <button key="next" type="submit" disabled={busy} className="oc-primary">
                  {step === 2 ? "Review" : "Continue"}
                </button>
              ) : (
                <button
                  key="save"
                  type="button"
                  disabled={busy}
                  className="oc-primary"
                  onClick={() => save(created ? "settings" : "create")}
                >
                  {busy ? "Saving…" : created ? "Save settings" : "Create company"}
                </button>
              )}
            </div>
          </form>
        </dialog>
      )}
    </section>
  );
}
