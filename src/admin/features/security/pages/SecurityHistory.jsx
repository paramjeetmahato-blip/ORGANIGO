import { useEffect, useState } from "react";
import API from "../../../../services/api";
import { getToken } from "../../../../utils/auth";
import "../styles/SecurityHistory.css";

const EVENTS = {
  LOGIN_SUCCESS: "Successful login",
  LOGIN_FAILED: "Failed login",
  AUTHENTICATOR_FAILED: "Authenticator rejected",
  LOGOUT: "Signed out",
  SESSION_EXPIRED: "Session expired",
  DEVICE_REVOKED: "Device session revoked",
  LOGOUT_ALL: "All sessions revoked",
  PASSWORD_CHANGED: "Password changed",
  PERMISSION_CHANGED: "Permissions changed",
  SETTINGS_CHANGED: "Settings changed",
  CUSTOMER_BLOCKED: "Customer blocked",
  CUSTOMER_UNBLOCKED: "Customer unblocked",
  RECOVERY_USED: "Recovery code used",
  NEW_DEVICE_LOGIN: "New device login",
  ORGANIZATION_APPROVED: "Organization approved",
  ORGANIZATION_REJECTED: "Organization rejected",
  ORGANIZATION_SUSPENDED: "Organization suspended",
  ORGANIZATION_REACTIVATED: "Organization reactivated",
  ORGANIZATION_PROFILE_UPDATED: "Organization profile updated",
  COMPANY_DRAFT_SAVED: "Company draft saved",
  COMPANY_CREATED: "Company created",
  COMPANY_SETTINGS_UPDATED: "Company settings updated",
  COMPANY_OWNERSHIP_UPDATED: "Company ownership updated",
  COMPANY_ENTRY_POSTED: "Company journal posted",
  COMPANY_ENTRY_REVERSED: "Company journal reversed",
  COMPANY_PROOF_DOWNLOADED: "Financial proof download authorized",
  OWNERSHIP_DOCUMENT_DOWNLOADED: "Ownership document download authorized",
  COMPLIANCE_RECORD_SAVED: "Compliance record saved",
  COMPLIANCE_CERTIFICATE_SAVED: "Compliance record and certificate saved",
  COMPLIANCE_CERTIFICATE_DOWNLOADED: "Compliance certificate download authorized",
  STORE_PROFILE_UPDATED: "Store profile updated",
  BRANCH_CITY_ASSIGNED: "Branch assigned to city",
  CITY_ACTIVATED: "City activated",
  CITY_SUSPENDED: "City suspended",
  CITY_MANAGER_ASSIGNED: "City manager assigned",
  CITY_MANAGER_ACTIVATED: "City manager activated",
  CITY_MANAGER_SUSPENDED: "City manager suspended",
  KITCHEN_PROFILE_UPDATED: "Kitchen profile updated",
  WEBSITE_CONTENT_PUBLISHED: "Website content published",
  WEBSITE_CONTENT_DRAFT_SAVED: "Website draft saved",
  WEBSITE_CONTENT_RESTORED: "Website content restored",
  SUBSCRIPTION_OFFER_UPDATED: "Subscription offer updated"
};

const LOGIN_EVENTS = [
  "LOGIN_SUCCESS",
  "LOGIN_FAILED",
  "AUTHENTICATOR_FAILED"
];

function formatDate(value) {
  const date = new Date(value);

  return value && Number.isFinite(date.getTime())
    ? date.toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata"
      })
    : "Unavailable";
}

export default function SecurityHistory({
  mode = "audit",
  onLogout
}) {
  const token = getToken();

  const [event, setEvent] = useState(
    mode === "login" ? "LOGIN_SUCCESS" : ""
  );

  const [severity, setSeverity] = useState("");
  const [outcome, setOutcome] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);

  const [entries, setEntries] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const historyKey = JSON.stringify([
    token, event, severity, outcome, from, to, page, refresh
  ]);

  const [historyScope, setHistoryScope] = useState({
    key: historyKey,
    onLogout
  });

  if (historyScope.key !== historyKey ||
      historyScope.onLogout !== onLogout) {
    setHistoryScope({ key: historyKey, onLogout });
    setLoading(true);
    setError("");
    setEntries([]);
    setPagination(null);
  }

  useEffect(() => {
    const controller = new AbortController();



    async function load() {
      try {
        if (!token || getToken() !== token) {
          throw new Error("Session unavailable.");
        }

        if (from && to && from > to) {
          throw new Error("Invalid date range.");
        }

        const params = new URLSearchParams({
          page: String(page),
          limit: "25"
        });

        if (event) params.set("event", event);
        if (severity) params.set("severity", severity);
        if (outcome) params.set("outcome", outcome);
        if (from) params.set("from", from);
        if (to) params.set("to", to);

        const response = await fetch(
          API + "/api/auth/security-audit?" + params,
          {
            cache: "no-store",
            headers: {
              Authorization: "Bearer " + token
            },
            signal: AbortSignal.any([
              controller.signal,
              AbortSignal.timeout(10000)
            ])
          }
        );

        if (
          controller.signal.aborted ||
          getToken() !== token
        ) return;

        if (
          response.status === 401 ||
          response.status === 403
        ) {
          onLogout("Your session has expired. Please sign in again.");
          return;
        }

        const data = await response.json();

        if (
          !response.ok ||
          data.success !== true ||
          !Array.isArray(data.entries) ||
          !data.pagination
        ) {
          throw new Error(
            data.message || "Unable to load security history."
          );
        }

        if (
          !controller.signal.aborted &&
          getToken() === token
        ) {
          setEntries(data.entries);
          setPagination(data.pagination);
        }

      } catch (err) {
        if (
          !controller.signal.aborted &&
          getToken() === token
        ) {
          setError(err.message);
        }
      } finally {
        if (
          !controller.signal.aborted &&
          getToken() === token
        ) {
          setLoading(false);
        }
      }
    }

    void load();

    return () => controller.abort();

  }, [
    token, event, severity, outcome,
    from, to, page, refresh, onLogout
  ]);

  function updateFilter(setter, value) {
    setter(value);
    setPage(1);
  }

  function resetFilters() {
    setEvent(mode === "login" ? "LOGIN_SUCCESS" : "");
    setSeverity("");
    setOutcome("");
    setFrom("");
    setTo("");
    setPage(1);
  }

  const availableEvents = mode === "login"
    ? LOGIN_EVENTS
    : Object.keys(EVENTS);

  return (
    <section className="og-security-page og-history">

      <header className="og-security-header">
        <div>
          <span>ACCOUNT ACTIVITY</span>
          <h1>
            {mode === "login" ? "Login history" : "Security audit logs"}
          </h1>
          <p>Review recorded security events for your account.</p>
        </div>

        <button
          disabled={loading}
          onClick={() => setRefresh(value => value + 1)}
        >
          Refresh history
        </button>
      </header>

      <div className="og-security-card">

        <div className="og-history-filters">

          <label>
            Event type
            <select
              value={event}
              onChange={e => updateFilter(setEvent, e.target.value)}
            >
              {mode !== "login" && <option value="">All events</option>}

              {availableEvents.map(value => (
                <option key={value} value={value}>
                  {EVENTS[value]}
                </option>
              ))}
            </select>
          </label>

          <label>
            Severity
            <select
              value={severity}
              onChange={e => updateFilter(setSeverity, e.target.value)}
            >
              <option value="">All severity levels</option>
              <option value="INFO">Information</option>
              <option value="WARNING">Warning</option>
              <option value="CRITICAL">Critical</option>
            </select>
          </label>

          <label>
            Outcome
            <select
              value={outcome}
              onChange={e => updateFilter(setOutcome, e.target.value)}
            >
              <option value="">All outcomes</option>
              <option value="SUCCESS">Success</option>
              <option value="FAILURE">Failure</option>
              <option value="BLOCKED">Blocked</option>
            </select>
          </label>

          <label>
            From date (UTC)
            <input
              type="date"
              value={from}
              onChange={e => updateFilter(setFrom, e.target.value)}
            />
          </label>

          <label>
            To date (UTC)
            <input
              type="date"
              value={to}
              onChange={e => updateFilter(setTo, e.target.value)}
            />
          </label>

          <button onClick={resetFilters}>
            Reset filters
          </button>

        </div>

        <small>Activity timestamps are displayed in IST. Date filters currently use UTC.</small>

      </div>

      <div className="og-security-card">

        <h2>Recorded activity</h2>

        {pagination && (
          <p>{pagination.total} matching records</p>
        )}

        {error && (
          <p role="alert" className="og-security-error">
            {error}
          </p>
        )}

        {loading ? (
          <p role="status">Loading security history...</p>
        ) : error ? null : entries.length === 0 ? (
          <p>No matching security events found.</p>
        ) : entries.map(entry => (
          <article className="og-history-row" key={entry.id}>

            <div className="og-history-details">
              <h3>{EVENTS[entry.event] || entry.event}</h3>
              <p>{formatDate(entry.createdAt)} IST</p>
              <p>IP: {entry.ipAddress || "Unavailable"}</p>

              {entry.reasonCode && (
                <p>
                  Reason: {entry.reasonCode.replace(/_/g, " ")}
                </p>
              )}

              {entry.userAgent && (
                <details>
                  <summary>Browser information</summary>
                  <p>{entry.userAgent}</p>
                </details>
              )}
            </div>

            <div className="og-history-status">
              <span className={
                "og-history-badge " +
                String(entry.severity).toLowerCase()
              }>
                {entry.severity}
              </span>

              <small>{entry.outcome}</small>
            </div>

          </article>
        ))}

        {pagination && (
          <div className="og-history-pagination">
            <button
              disabled={loading || page <= 1}
              onClick={() => setPage(value => value - 1)}
            >
              Previous
            </button>

            <span>
              Page {page} of {Math.max(1, pagination.totalPages)}
            </span>

            <button
              disabled={
                loading ||
                page >= pagination.totalPages ||
                page >= 1000
              }
              onClick={() => setPage(value => value + 1)}
            >
              Next
            </button>
          </div>
        )}

      </div>

    </section>
  );
}
