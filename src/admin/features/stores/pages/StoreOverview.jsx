import StoreProfileEdit from "../components/StoreProfileEdit";
import useStoreProfileEdit from "../hooks/useStoreProfileEdit";
import StoreDetails from "../components/StoreDetails";
import useStoreDetails from "../hooks/useStoreDetails";
import { useEffect, useState } from "react";
import { getToken } from "../../../../utils/auth";
import { getStoreOverview } from "../services/storeAdminApi";
import StoreOverviewStats from "../components/StoreOverviewStats";
import StoreOverviewTable from "../components/StoreOverviewTable";
import "../styles/StoreOverview.css";

export default function StoreOverview({ onLogout }) {
  const details = useStoreDetails(onLogout);

  const [search, setSearch] = useState("");
  const [submittedSearch, setSubmittedSearch] = useState("");
  const [type, setType] = useState("ALL");
  const [status, setStatus] = useState("ALL");
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);

  const profile = useStoreProfileEdit({
    onLogout,
    onRefresh: () => {
      details.retryDetails();
      setRefresh(value => value + 1);
    }
  });

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [storeScope, setStoreScope] = useState([page, type, status, submittedSearch, refresh, onLogout]);

  if (!Object.is(storeScope[0], page) || !Object.is(storeScope[1], type) || !Object.is(storeScope[2], status) || !Object.is(storeScope[3], submittedSearch) || !Object.is(storeScope[4], refresh) || !Object.is(storeScope[5], onLogout)) {
    setStoreScope([page, type, status, submittedSearch, refresh, onLogout]);
    setLoading(true);
    setError("");
    setData(null);
  }

  useEffect(() => {
    let cancelled = false;
    const token = getToken();



    async function load() {
      try {
        const result = await getStoreOverview({
          page,
          limit: 25,
          type,
          status,
          search: submittedSearch
        });

        if (cancelled || getToken() !== token) return;

        if (
          page > 1 &&
          page > result.pagination.totalPages
        ) {
          setPage(
            Math.max(1, result.pagination.totalPages)
          );
          return;
        }

        setData(result);

      } catch (err) {
        if (cancelled || getToken() !== token) return;

        if (err.status === 401 || err.status === 403) {
          onLogout?.("Please sign in again.");
          return;
        }

        setError(
          err.message || "Unable to load stores."
        );

      } finally {
        if (!cancelled && getToken() === token) {
          setLoading(false);
        }
      }
    }

    load();

    return () => {
      cancelled = true;
    };

  }, [
    page,
    type,
    status,
    submittedSearch,
    refresh,
    onLogout
  ]);

  function submitSearch(event) {
    event.preventDefault();
    setPage(1);
    setSubmittedSearch(search.trim());
    setRefresh(value => value + 1);
  }

  function resetFilters() {
    setSearch("");
    setSubmittedSearch("");
    setType("ALL");
    setStatus("ALL");
    setPage(1);
    setRefresh(value => value + 1);
  }

  const totalPages = Math.min(
    1000,
    data?.pagination?.totalPages || 0
  );

  return (
    <>
    <section className="og-store-overview">

      <header className="og-store-header">
        <div>
          <h1>Stores &amp; Branches</h1>
          <p>Manage your entire business network.</p>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => setRefresh(value => value + 1)}
        >
          Refresh
        </button>
      </header>

      {profile.notice && (
        <div className="og-store-profile-notice" role="status">
          <span>{profile.notice}</span>
          <button
            type="button"
            onClick={profile.clearNotice}
          >
            Dismiss
          </button>
        </div>
      )}

      <StoreOverviewStats
        statistics={data?.statistics}
        loading={loading}
      />

      <section className="og-store-directory">

        <h2>Store directory</h2>

        <p className="og-store-description">
          Store status and organization approval are
          managed separately from delivery availability.
        </p>

        <form
          className="og-store-filters"
          onSubmit={submitSearch}
        >
          <input
            type="search"
            aria-label="Search stores"
            placeholder="Search name, code or city"
            maxLength={100}
            value={search}
            onChange={event =>
              setSearch(event.target.value)
            }
          />

          <button type="submit">
            Search
          </button>

          <select
            aria-label="Store type"
            value={type}
            onChange={event => {
              setType(event.target.value);
              setPage(1);
            }}
          >
            <option value="ALL">All store types</option>
            <option value="OWN">Own stores</option>
            <option value="FRANCHISE">Franchise</option>
            <option value="PARTNER">Partner</option>
          </select>

          <select
            aria-label="Store status"
            value={status}
            onChange={event => {
              setStatus(event.target.value);
              setPage(1);
            }}
          >
            <option value="ALL">All statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </select>

          <button
            type="button"
            onClick={resetFilters}
          >
            Reset
          </button>
        </form>

        {loading && (
          <div className="og-store-loading" role="status">
            Loading store directory...
          </div>
        )}

        {error && (
          <div className="og-store-error" role="alert">
            <p>{error}</p>

            <button
              type="button"
              onClick={() =>
                setRefresh(value => value + 1)
              }
            >
              Try again
            </button>
          </div>
        )}

        {!loading && !error && data && (
          <>
            <p className="og-store-result-count">
              {data.pagination.total.toLocaleString("en-IN")}
              {" matching stores"}
            </p>

            <StoreOverviewTable
                stores={data.stores}
                onView={details.openDetails}
              />

            {totalPages > 1 && (
              <nav
                className="og-store-pagination"
                aria-label="Store directory pages"
              >
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage(value => value - 1)}
                >
                  Previous
                </button>

                <span>
                  Page {page} of {totalPages}
                </span>

                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage(value => value + 1)}
                >
                  Next
                </button>
              </nav>
            )}
          </>
        )}
      </section>
    </section>

      {details.selectedId && !profile.editingStore && (
        <StoreDetails
          store={details.store}
          loading={details.loading}
          error={details.error}
          onClose={details.closeDetails}
          onRetry={details.retryDetails}
          onEdit={profile.openEdit}
        />
      )}
      {profile.editingStore && (
        <StoreProfileEdit
          key={profile.editingStore._id}
          store={profile.editingStore}
          saving={profile.saving}
          error={profile.error}
          onClose={profile.closeEdit}
          onSave={profile.saveProfile}
        />
      )}
    </>
  );
}
