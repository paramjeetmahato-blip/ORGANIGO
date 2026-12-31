import Ownership from "../components/Ownership";
import {getOrganizationActions,ACTION_LABELS} from "../utils/organizationActions.mjs";
import ComplianceCentre from "../components/ComplianceCentre";
import CompanySetup from "../components/CompanySetup";
import { useEffect, useState, useRef } from "react";


import OrganizationTable from "../components/OrganizationTable";
import OrganizationDetails from "../components/OrganizationDetails";
import OrganizationProfileEdit from "../components/OrganizationProfileEdit";
import OrganizationActionConfirm from "../components/OrganizationActionConfirm";
import { getToken } from "../../../../utils/auth";

import {
  getOrganizations,
  getOrganization,
  changeOrganizationStatus,
  saveOrganizationProfile
} from "../services/organizationApi";

import {
  summarizeOrganizations,
  filterOrganizations
} from "../utils/organizationFilters.mjs";

import "../styles/OrganizationManagement.css";

export default function OrganizationManagement({ onLogout }) {
  const [organizations, setOrganizations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");

  const [pendingAction, setPendingAction] = useState(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState(null);

  const actionLock = useRef(false);

  const [editingOrganization, setEditingOrganization] = useState(null);
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [status, setStatus] = useState("ALL");
  const [refresh, setRefresh] = useState(0);

  const [selectedId, setSelectedId] = useState(null);
  const [details, setDetails] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState("");

  const [listScope, setListScope] = useState({ refresh, onLogout });

  if (listScope.refresh !== refresh || listScope.onLogout !== onLogout) {
    setListScope({ refresh, onLogout });
    setLoading(true);
    setError("");
    setOrganizations([]);
  }

  const [detailsScope, setDetailsScope] = useState({ selectedId, onLogout });

  if (detailsScope.selectedId !== selectedId || detailsScope.onLogout !== onLogout) {
    setDetailsScope({ selectedId, onLogout });
    setDetails(null);
    setDetailsError("");
    setDetailsLoading(Boolean(selectedId));
  }

  useEffect(() => {
    const controller = new AbortController();



    getOrganizations(controller.signal)
      .then(data => {
        if (!controller.signal.aborted) {
          setOrganizations(data);
        }
      })
      .catch(err => {
        if (controller.signal.aborted) return;

        if (err.status === 401 || err.status === 403) {
          onLogout?.("Please sign in again.");
          return;
        }

        setError(err.message || "Unable to load organizations.");
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [refresh, onLogout]);

  useEffect(() => {
    if (!selectedId) return;

    const controller = new AbortController();



    getOrganization(selectedId, controller.signal)
      .then(data => {
        if (!controller.signal.aborted) {
          setDetails(data);
        }
      })
      .catch(err => {
        if (controller.signal.aborted) return;

        if (err.status === 401 || err.status === 403) {
          onLogout?.("Please sign in again.");
          return;
        }

        setDetailsError(err.message || "Unable to load details.");
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setDetailsLoading(false);
        }
      });

    return () => controller.abort();
  }, [selectedId, onLogout]);

  function openProfileEditor(organization) {
    if (actionLock.current || !organization.updatedAt) return;

    setProfileError("");
    setNotice(null);
    setSelectedId(null);
    setDetails(null);
    setEditingOrganization(organization);
  }

  async function saveProfile(payload) {
    if (!editingOrganization || actionLock.current) return;

    const token = getToken();
    const id = editingOrganization._id;

    actionLock.current = true;
    setProfileBusy(true);
    setProfileError("");

    try {
      const result = await saveOrganizationProfile(id, payload);

      if (getToken() !== token) return;

      setEditingOrganization(null);

      setNotice({
        type: result.auditRecorded === true
          ? "success"
          : "warning",

        message: result.auditRecorded === true
          ? "Organization profile updated successfully."
          : "Profile updated, but audit recording could not be confirmed."
      });

      setRefresh(value => value + 1);

    } catch (err) {
      if (getToken() !== token) return;

      if (err.status === 401 || err.status === 403) {
        onLogout?.("Please sign in again.");
        return;
      }

      if (err.status === 400) {
        setProfileError(
          err.message || "Please check the profile fields."
        );

        return;
      }

      setEditingOrganization(null);

      setNotice({
        type: "warning",
        message: err.status === 409
          ? "Profile changed in another session. Open the latest profile before editing."
          : "Save could not be confirmed. Review the refreshed profile before retrying."
      });

      setRefresh(value => value + 1);

    } finally {
      actionLock.current = false;
      setProfileBusy(false);
    }
  }

  function openAction(organization, action) {
    if (actionLock.current) return;

    setActionError("");
    setNotice(null);
    setPendingAction({ organization, action });
  }

  async function confirmAction() {
    if (!pendingAction || actionLock.current) return;

    const token = getToken();

    actionLock.current = true;
    setActionBusy(true);
    setActionError("");

    try {
      const result = await changeOrganizationStatus(
        pendingAction.organization._id,
        pendingAction.action
      );

      if (getToken() !== token) return;

      setPendingAction(null);

      setNotice({
        type: result.auditRecorded === true
          ? "success"
          : "warning",

        message: result.auditRecorded === true
          ? "Organization status updated successfully."
          : "Status updated, but audit recording could not be confirmed."
      });

      setRefresh(value => value + 1);

    } catch (err) {
      if (getToken() !== token) return;

      if (err.status === 401 || err.status === 403) {
        onLogout?.("Please sign in again.");
        return;
      }

      setPendingAction(null);

      setNotice({
        type: "warning",
        message: err.status === 409
          ? "Organization status changed. Review the refreshed record."
          : "Update could not be confirmed. Review the refreshed record before retrying."
      });

      setRefresh(value => value + 1);

    } finally {
      actionLock.current = false;
      setActionBusy(false);
    }
  }

  const [companyId,setCompanyId] = useState(null);
  const mainCompany = organizations.find(row=>row._id===companyId);
  const external = organizations.filter(row=>row._id!==companyId);
  const counts = summarizeOrganizations(external);
  const filtered = filterOrganizations(
    external,
    status,
    query
  );

  return (
    <section className="og-org-management">
      <header className="og-org-heading">
        <div>
          <span className="og-org-eyebrow">
            BUSINESS MANAGEMENT
          </span>
          <h1>Company &amp; organizations</h1>
          <p>Manage registered businesses and their platform access.</p>
        </div>

        <button
          type="button"
          className="og-org-button"
          disabled={loading}
          onClick={() => setRefresh(value => value + 1)}
        >
          {loading ? "Loading..." : "Refresh"}
        </button>
      </header>

      {notice && (
        <div
          className={"og-org-notice " + notice.type}
          role="status"
        >
          {notice.message}
        </div>
      )}

      <CompanySetup onIdentity={setCompanyId} onLogout={onLogout} organizations={organizations} refresh={refresh}
        onCreated={() => { setStatus("ALL"); setQuery(""); setRefresh(n => n + 1); }} />

      {mainCompany && <>
        <div className="own-controls">
          <span>{mainCompany.organizationCode} · {mainCompany.isActive ? "Active" : "Inactive"}</span>
          <button type="button" className="og-org-button" onClick={() => {
            setDetails(null); setDetailsError(""); setDetailsLoading(true); setSelectedId(companyId);
          }}>View details</button>
          {getOrganizationActions(mainCompany.approvalStatus).map(action=>
            <button type="button" key={action} disabled={actionBusy}
              className={"og-org-button "+(["reject","suspend"].includes(action)?"og-org-danger":"og-org-primary")}
              onClick={()=>openAction(mainCompany,action)}>{ACTION_LABELS[action]}</button>)}
        </div>
        <Ownership key={companyId} companyId={companyId} refresh={refresh} onLogout={onLogout}/>
      </>}
      {companyId && !mainCompany && !loading && !error &&
        <p role="alert">Company missing from the directory. Refresh to check the company link.</p>}
      {error && companyId===null && <p role="alert">{error}</p>}
      <ComplianceCentre onLogout={onLogout} refresh={refresh} />

      {companyId!==null && <section className="og-org-panel oc-directory">
        <h2>External organizations</h2>
        <div className="oc-filters" role="group" aria-label="Filter by approval status">
          {["ALL","PENDING","APPROVED","REJECTED","SUSPENDED"].map((key,i)=>
            <button key={key} type="button" aria-pressed={status===key}
              onClick={()=>setStatus(key)}>
              {["All","Pending","Approved","Rejected","Suspended"][i]}
              <span>{loading || error?"—":counts[key==="ALL"?"total":key.toLowerCase()]}</span>
            </button>)}
        </div>
        <div className="og-org-toolbar">
          <label>
            Search organizations
            <input
              type="search"
              placeholder="Business name, code, owner or city"
              value={query}
              onChange={event => setQuery(event.target.value)}
            />
          </label>

          <button
            type="button"
            className="og-org-button"
            onClick={() => {
              setQuery("");
              setStatus("ALL");
            }}
          >
            Reset filters
          </button>
        </div>

        {loading && (
          <p role="status">Loading organizations...</p>
        )}

        {error && (
          <div className="og-org-error" role="alert">
            {error}
          </div>
        )}

        {!loading && !error && (
          <>
            <p className="og-org-result-count">
              Showing {filtered.length} of {external.length} organizations
            </p>

            {!external.length ? <div className="oc-empty">
              <strong>No external organizations yet</strong>
              <p>Partner and franchise organizations appear here. Your own company is managed separately.</p>
            </div> : <OrganizationTable
              organizations={filtered}
              busy={actionBusy}
              onAction={openAction}
              onView={id => {
                setDetails(null);
                setDetailsError("");
                setDetailsLoading(true);
                setSelectedId(id);
              }}
            />}
          </>
        )}
      </section>}

      {pendingAction && (
        <OrganizationActionConfirm
          key={
            pendingAction.organization._id +
            pendingAction.action
          }
          organization={pendingAction.organization}
          action={pendingAction.action}
          busy={actionBusy}
          error={actionError}
          onConfirm={confirmAction}
          onCancel={() => {
            if (!actionLock.current) {
              setPendingAction(null);
              setActionError("");
            }
          }}
        />
      )}

      {editingOrganization && (
        <OrganizationProfileEdit
          key={editingOrganization._id}
          organization={editingOrganization}
          busy={profileBusy}
          error={profileError}
          onSave={saveProfile}
          onCancel={() => {
            if (!actionLock.current) {
              setEditingOrganization(null);
              setProfileError("");
            }
          }}
        />
      )}

      {selectedId && (
        <OrganizationDetails
          key={selectedId}
          onEdit={openProfileEditor}
          organization={details}
          loading={detailsLoading}
          error={detailsError}
          onClose={() => {
            setSelectedId(null);
            setDetails(null);
          }}
        />
      )}
    </section>
  );
}
