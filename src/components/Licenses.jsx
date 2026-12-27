import { useEffect, useState } from "react";
import API_BASE_URL from "../services/api";
import { getToken } from "../utils/auth";
import "../styles/customer/Licenses.css";

const url = API_BASE_URL + "/api/licenses";
const fields = [
  ["business", "Registered business name", 160],
  ["gstin", "GSTIN", 15],
  ["fssai", "FSSAI licence / registration number", 14],
  ["other", "Other public licences and registrations", 250],
];

export default function Licenses({ editable = false }) {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    fetch(url, { signal: controller.signal })
      .then(async response => {
        const result = await response.json();
        if (!response.ok || !fields.every(([key]) => typeof result?.[key] === "string")) {
          throw new Error();
        }
        setData(result);
      })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [attempt]);

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch(url, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + getToken() },
        body: JSON.stringify(data),
      });
      const result = await response.json();
      if (!response.ok) {
        setMessage(result.message || "Could not publish. Please retry.");
        return;
      }
      setData(result);
      setMessage("Saved. Published Website Management sections take priority on the customer page.");
    } catch {
      setMessage("Could not confirm the update. Check your connection and retry.");
    } finally {
      setSaving(false);
    }
  }

  if (failed) return <p role="alert">Could not load licences. <button onClick={() => {
    setFailed(false);
    setAttempt(value => value + 1);
  }}>Retry</button></p>;
  if (!data) return <p role="status">Loading registrations...</p>;
  if (!editable) {
    const published = fields.filter(([key]) => data[key]);
    return published.length ? published.map(([key, label]) => (
      <section key={key} className="about-section">
        <h3>{label}</h3><p style={{ overflowWrap: "anywhere" }}>{data[key]}</p>
      </section>
    )) : <p>No registration details have been published yet.</p>;
  }
  return (
    <form className="about-organigo-card licence-editor" onSubmit={save}>
      <h2>Licences &amp; registrations</h2>
      <p>These public details appear when Website Management has no visible licence sections. Check each number before saving.</p>
      {fields.map(([key, label, maxLength]) => (
        <label key={key}>{label}
          <input value={data[key]} disabled={saving} maxLength={maxLength}
            inputMode={key === "fssai" ? "numeric" : "text"}
            onChange={event => {
              setData({ ...data, [key]: event.target.value });
              setMessage("");
            }} />
        </label>
      ))}
      <button type="submit" disabled={saving}>{saving ? "Saving..." : "Save and publish"}</button>
      <span role="status">{message}</span>
    </form>
  );
}
