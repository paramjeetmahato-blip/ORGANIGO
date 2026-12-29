import {useEffect, useState} from "react";
import {Link, useNavigate} from "react-router-dom";
import API_BASE_URL from "../services/api";
import {clearSession, getToken, getUser} from "../utils/auth";
import "../styles/customer/AccountPrivacy.css";
import PushSettings from "../components/notifications/PushSettings";

export default function AccountPrivacy() {
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const [requested, setRequested] = useState(false);
  const [testCode, setTestCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [session] = useState(getToken);

  useEffect(() => {
    if (!seconds) return;
    const timer = setTimeout(() => setSeconds(n => n - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);

  async function submit(verify) {
    if (busy || (verify ? !confirmed || !/^\d{6}$/.test(code) : seconds > 0)) return;
    if (!session || session !== getToken()) return navigate("/login", {replace:true});
    setBusy(true);
    setError("");
    try {
      const response = await fetch(API_BASE_URL + "/api/customer/account-deletion/" +
        (verify ? "verify-otp" : "request-otp"), {
        method:"POST",
        headers:{"Content-Type":"application/json", Authorization:"Bearer " + session},
        body:JSON.stringify(verify ? {otp:code, confirmDelete:true} : {}),
        cache:"no-store"
      });
      const data = await response.json();
      if (session !== getToken()) return;
      if (!response.ok || !data.success) {
        setError(data.message || "Please try again.");
        return;
      }
      if (verify) {
        clearSession();
        navigate("/shop", {replace:true});
        return;
      }
      setRequested(true);
      setCode("");
      setConfirmed(false);
      setTestCode(data.devOtp || "");
      setSeconds(60);
    } catch {
      setError(verify ? "Could not confirm deletion. Check your account before retrying." : "Unable to request a code. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="privacy-settings">
    <h1>Account &amp; privacy</h1>
    <Link to="/account?edit=profile">Edit profile</Link>
    <Link to="/about/privacy">Privacy policy</Link>
    <PushSettings/>
    <h2>Delete account</h2>
    <p>This permanently deletes your account and saved addresses. Complete active orders and resolve any organisation links first.</p>
    {requested && <>
      <p role="status">{testCode ? "Developer OTP: " + testCode : "Enter the code sent to your mobile ending in " + String(getUser()?.phone || "").slice(-4)}. Valid for 5 minutes.</p>
      <label>6-digit deletion code
        <input type="text" inputMode="numeric" autoComplete="one-time-code" value={code}
          disabled={busy} onChange={e => setCode(e.target.value.replace(/\D/g,"").slice(0,6))}/>
      </label>
      <label><input type="checkbox" disabled={busy} checked={confirmed}
        onChange={e => setConfirmed(e.target.checked)}/> I understand this cannot be undone.</label>
      <button className="erase-account" disabled={busy || !confirmed || code.length !== 6}
        onClick={() => submit(true)}>Verify &amp; permanently delete</button>
    </>}
    {error && <p role="alert">{error} <Link to="/account/support">Get help</Link></p>}
    <button disabled={busy || seconds > 0} onClick={() => submit(false)}>
      {busy ? "Please wait..." : seconds ? "Resend in " + seconds + "s" : requested ? "Resend code" : "Request deletion OTP"}
    </button>
    <Link to="/account">Cancel</Link>
  </main>;
}
