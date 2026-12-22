import { useEffect, useRef, useState } from "react";
import "../styles/AdminSessionWarning.css";

export default function AdminSessionWarning({
  remainingMs,
  onContinue,
  onLogout
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();

    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  const seconds = Math.max(
    0,
    Math.ceil(remainingMs / 1000)
  );

  const countdown =
    String(Math.floor(seconds / 60)).padStart(2, "0") +
    ":" +
    String(seconds % 60).padStart(2, "0");

  async function handleContinue() {
    if (busy || seconds === 0) return;

    setBusy(true);
    setError("");

    try {
      const success = await onContinue();

      if (!success) {
        setError(
          "Session could not be renewed. Retry before expiry."
        );
      }
    } catch {
      setError("Verification unavailable. Please retry.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="og-session-warning"
      aria-labelledby="og-session-title"
      aria-describedby="og-session-description"
      onCancel={event => event.preventDefault()}
    >
      <div className="og-session-icon" aria-hidden="true">
        &#128274;
      </div>

      <h2 id="og-session-title">
        Your session is expiring
      </h2>

      <p id="og-session-description">
        For your security, ORGANIGO will automatically
        sign you out due to inactivity.
      </p>

      <div className="og-session-countdown">
        {countdown}
      </div>

      <p>Time remaining</p>

      <progress
        max={60}
        value={Math.min(60, seconds)}
        aria-label="Session time remaining"
      />

      {error && (
        <p role="alert" className="og-session-error">
          {error}
        </p>
      )}

      <div className="og-session-actions">
        <button
          type="button"
          onClick={onLogout}
          className="og-session-logout"
        >
          Logout now
        </button>

        <button
          type="button"
          onClick={handleContinue}
          disabled={busy || seconds === 0}
          className="og-session-continue"
        >
          {busy ? "Verifying..." : "Stay signed in"}
        </button>
      </div>

      <small>ORGANIGO Super Admin Security</small>
    </dialog>
  );
}
