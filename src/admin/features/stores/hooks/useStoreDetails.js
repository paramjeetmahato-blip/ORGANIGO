import { useEffect, useState } from "react";
import { getToken } from "../../../../utils/auth";
import { getStoreDetails } from "../services/storeAdminApi";

export default function useStoreDetails(onLogout) {
  const [selectedId, setSelectedId] = useState(null);
  const [store, setStore] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  function openDetails(id) {
    if (
      typeof id !== "string" ||
      !/^[a-f0-9]{24}$/i.test(id)
    ) return;

    setStore(null);
    setError("");
    setLoading(true);
    setSelectedId(id);
    setRevision(value => value + 1);
  }

  function closeDetails() {
    setSelectedId(null);
    setStore(null);
    setError("");
    setLoading(false);
  }

  function retryDetails() {
    if (!selectedId) return;

    setStore(null);
    setError("");
    setLoading(true);
    setRevision(value => value + 1);
  }

  useEffect(() => {
    if (!selectedId) return;

    let cancelled = false;
    const token = getToken();

    function isCurrent() {
      return !cancelled && getToken() === token;
    }

    async function loadDetails() {
      try {
        const result = await getStoreDetails(selectedId);

        if (!isCurrent()) return;

        if (String(result._id) !== selectedId) {
          throw new Error("Store details mismatch.");
        }

        setStore(result);
      } catch (err) {
        if (!isCurrent()) return;

        if (err.status === 401 || err.status === 403) {
          closeDetails();
          onLogout?.("Please sign in again.");
          return;
        }

        setError(
          err.message || "Unable to load store details."
        );
      } finally {
        if (isCurrent()) setLoading(false);
      }
    }

    void loadDetails();

    return () => {
      cancelled = true;
    };
  }, [selectedId, revision, onLogout]);

  return {
    selectedId,
    store,
    loading,
    error,
    openDetails,
    closeDetails,
    retryDetails
  };
}
