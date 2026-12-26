import {useBrand} from "../branding/brand";
import { useState } from "react";
import "../styles/customer/TesterAccess.css";

export default function TesterAccess({ api, invite, onSuccess, onClose }) {
  const brand = useBrand();
  const [value, setValue] = useState("");
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const owner = !invite;
  const local = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(location.hostname);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    if (!owner && !/^[6-9]\d{9}$/.test(value)) {
      setMessage("Enter your 10-digit mobile number.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(api + (owner ? "/tester-invite" : "/tester-login"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(owner ? { ownerKey: value.trim() } : { phone: value, code: invite }),
      });
      const data = await response.json();
      if (!response.ok) {
        setMessage(data.message || "Please try again.");
        return;
      }
      setValue("");
      if (owner) setLink(location.origin + "/#invite=" + data.code);
      else await onSuccess(data);
    } catch {
      setMessage("Connection failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setMessage("Copied. Send this link privately to one friend.");
    } catch {
      setMessage("Select the link above and copy it manually.");
    }
  }

  return (
    <section className="tester-access">
      <h2>{owner ? "Create tester link" : "Welcome to "+brand.name}</h2>
      <p className="auth-subtitle">{owner
        ? "One private link per friend. Valid for 30 days."
        : "Enter your mobile number to try "+brand.name+". No OTP needed."}</p>
      {owner && local ? <p>Open your deployed website to create a shareable link.</p> : link ? (
        <div className="tester-result">
          <code>{link}</code>
          <p>This link will work only with the first number used.</p>
          <button type="button" className="auth-primary-button" onClick={copy}>Copy link</button>
          <button type="button" className="tester-link" onClick={() => {setLink(""); setMessage("");}}>Create another link</button>
        </div>
      ) : (
        <form onSubmit={submit} autoComplete="off">
          {owner ? <input type="password" autoComplete="new-password" required disabled={busy}
            aria-label="Private owner key" placeholder="Private owner key"
            value={value} onChange={e => setValue(e.target.value)} /> :
            <div className="phone-input-wrapper">
              <span>+91</span>
              <input type="tel" aria-label="Mobile number" inputMode="numeric" placeholder="Mobile number"
                required value={value} disabled={busy}
                onChange={e => setValue(e.target.value.replace(/\D/g, "").slice(0, 10))} />
            </div>}
          {owner && <small>Use TEST_LOGIN_KEY from Render. Never share this key.</small>}
          <button className="auth-primary-button" disabled={busy}>
            {busy ? "Please wait..." : owner ? "Generate link" : "Log in"}
          </button>
        </form>
      )}
      {message && <p role="status">{message}</p>}
      {owner && <button type="button" disabled={busy} className="tester-link" onClick={onClose}>Back to login</button>}
    </section>
  );
}
