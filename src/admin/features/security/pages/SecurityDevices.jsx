import { useState, useEffect, useCallback, useRef } from "react";
import API from "../../../../services/api";
import { getToken } from "../../../../utils/auth";
import "../styles/SecurityDevices.css";

const BASE = API + "/api/auth";

function deviceName(agent = "") {
  const os =
    /Android/i.test(agent) ? "Android" :
    /iPhone|iPad/i.test(agent) ? "iOS" :
    /Windows/i.test(agent) ? "Windows" :
    /Macintosh/i.test(agent) ? "macOS" :
    /Linux/i.test(agent) ? "Linux" : "Unknown device";

  const browser =
    /Edg/i.test(agent) ? "Edge" :
    /Firefox/i.test(agent) ? "Firefox" :
    /Chrome/i.test(agent) ? "Chrome" :
    /Safari/i.test(agent) ? "Safari" : "Unknown browser";

  return os + " · " + browser;
}

function formatDate(value) {
  if (!value) return "Unavailable";

  const date = new Date(value);

  return Number.isFinite(date.getTime())
    ? date.toLocaleString("en-IN")
    : "Unavailable";
}

export default function SecurityDevices({ onLogout }) {
  const token = getToken();

  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const actionLock = useRef(false);

  const request = useCallback(async (path, method = "GET", signal) => {
    if (!token || getToken() !== token) {
      throw new Error("Session unavailable.");
    }

    const response = await fetch(BASE + path, {
      method,
      cache: "no-store",
      headers: {
        Authorization: "Bearer " + token
      },
      signal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(10000)])
        : AbortSignal.timeout(10000)
    });

    if (getToken() !== token) {
      throw new Error("Session changed.");
    }

    if (response.status === 401 || response.status === 403) {
      onLogout("Your session has expired. Please sign in again.");
      throw new Error("Session expired.");
    }

    const data = await response.json();

    if (!response.ok || data.success !== true) {
      throw new Error(data.message || "Request failed.");
    }

    return data;
  }, [token, onLogout]);

  const load = useCallback(async signal => {


    try {
      const data = await request("/admin-sessions", "GET", signal);

      if (!signal?.aborted && getToken() === token) {
        if (!Array.isArray(data.sessions)) {
          throw new Error("Invalid session response.");
        }

        setSessions(data.sessions);
      }
    } catch (err) {
      if (!signal?.aborted && getToken() === token) {
        setSessions([]);
        setError(err.message);
      }
    } finally {
      if (!signal?.aborted && getToken() === token) {
        setLoading(false);
      }
    }
  }, [request, token]);

  const [deviceScope, setDeviceScope] = useState({ token, onLogout });

  if (deviceScope.token !== token ||
      deviceScope.onLogout !== onLogout) {
    setDeviceScope({ token, onLogout });
    setSessions([]);
    setLoading(true);
    setError("");
    setMessage("");
  }

  useEffect(() => {
    const controller = new AbortController();

    Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        return load(controller.signal);
      }
    });

    return () => controller.abort();
  }, [load]);

  async function refreshSessions() {
    setLoading(true);
    setError("");
    await load();
  }

  async function revokeDevice(id) {
    if (actionLock.current) return;

    if (!window.confirm("Revoke access for this session?")) {
      return;
    }

    actionLock.current = true;
    setBusy(true);
    setError("");
    setMessage("");

    try {
      await request(
        "/admin-sessions/" + encodeURIComponent(id),
        "DELETE"
      );

      setMessage("Device session revoked.");
      await refreshSessions();
    } catch (err) {
      setError(err.message);
    } finally {
      actionLock.current = false;
      setBusy(false);
    }
  }

  async function logoutAll() {
    if (actionLock.current) return;

    if (!window.confirm(
      "Sign out all sessions, including this one?"
    )) return;

    actionLock.current = true;
    setBusy(true);
    setError("");
    setMessage("");

    try {
      await request("/admin-session/logout-all", "POST");

      if (getToken() === token) {
        onLogout("All device sessions have been revoked.");
      }
    } catch (err) {
      setError(err.message);
    } finally {
      actionLock.current = false;
      setBusy(false);
    }
  }

  return (
    <section className="og-security-page">
      <header className="og-security-header">
        <div>
          <span>ACCOUNT PROTECTION</span>
          <h1>Security &amp; Devices</h1>
          <p>Manage access to your Super Admin account.</p>
        </div>

        <button
          type="button"
          disabled={loading || busy}
          onClick={refreshSessions}
        >
          Refresh sessions
        </button>
      </header>

      <div className="og-security-summary">
        <article>
          <small>Authentication</small>
          <strong>Google Authenticator</strong>
          <p>Password + 6-digit security code</p>
        </article>

        <article>
          <small>Inactivity timeout</small>
          <strong>15 minutes</strong>
          <p>Automatic session expiry</p>
        </article>

        <article>
          <small>Maximum session</small>
          <strong>8 hours</strong>
          <p>Login required after expiry</p>
        </article>
      </div>

      <div className="og-security-card">
        <h2>Active sessions</h2>
        <p>Review browsers currently authorized to access your account.</p>

        {error && <p role="alert" className="og-security-error">{error}</p>}
        {message && <p role="status">{message}</p>}

        {loading ? (
          <p role="status">Loading secure sessions...</p>
        ) : sessions.length === 0 ? (
          <p>No active sessions available.</p>
        ) : sessions.map(session => (
          <article className="og-device-row" key={session.id}>
            <div className="og-device-info">
              <h3>{deviceName(session.userAgent)}</h3>

              {session.current && (
                <span className="og-current-device">
                  Current session
                </span>
              )}

              <p>IP address: {session.ipAddress || "Unavailable"}</p>
              <p>Login: {formatDate(session.loginAt)}</p>
              <p>Last activity: {formatDate(session.lastActivityAt)}</p>
              <p>Expires: {formatDate(session.expiresAt)}</p>
            </div>

            {!session.current && (
              <button
                type="button"
                className="og-security-danger"
                disabled={busy || loading}
                onClick={() => revokeDevice(session.id)}
              >
                Revoke session
              </button>
            )}
          </article>
        ))}

        <small>
          Device names are estimated from browser information.
        </small>
      </div>

      <div className="og-security-card og-security-emergency">
        <h2>Emergency sign out</h2>
        <p>
          Revoke every active session if you suspect
          unauthorized account access.
        </p>

        <button
          type="button"
          className="og-security-danger"
          disabled={busy}
          onClick={logoutAll}
        >
          Logout all devices
        </button>
      </div>
    </section>
  );
}
