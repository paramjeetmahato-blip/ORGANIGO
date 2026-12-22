import { useEffect, useRef, useState } from "react";

import { getToken } from "../../../../utils/auth";
import { saveStoreProfile } from "../services/storeAdminApi";

export default function useStoreProfileEdit({
  onLogout,
  onRefresh
}) {
  const [editingStore, setEditingStore] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const lock = useRef(false);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;

    return () => {
      mounted.current = false;
    };
  }, []);

  function openEdit(store) {
    if (lock.current || !store?._id || !store.updatedAt) {
      return;
    }

    setError("");
    setNotice("");
    setEditingStore(store);
  }

  function closeEdit() {
    if (lock.current) return;

    setEditingStore(null);
    setError("");
  }

  async function saveProfile(payload) {
    if (lock.current || !editingStore?._id) return;

    const token = getToken();

    if (!token) {
      onLogout?.("Please sign in again.");
      return;
    }

    lock.current = true;
    setSaving(true);
    setError("");

    const isCurrent = () =>
      mounted.current && getToken() === token;

    try {
      const result = await saveStoreProfile(
        String(editingStore._id),
        payload
      );

      if (!isCurrent()) return;

      setEditingStore(null);

      setNotice(
        result.auditRecorded === true
          ? "Store profile updated successfully."
          : "Profile saved, but security audit recording could not be confirmed."
      );

      onRefresh?.();

    } catch (err) {
      if (!isCurrent()) return;

      if (err.status === 401 || err.status === 403) {
        setEditingStore(null);
        onLogout?.("Please sign in again.");
        return;
      }

      if (err.status === 400) {
        setError(err.message || "Check the profile information.");
        return;
      }

      setEditingStore(null);

      setNotice(
        err.status === 409
          ? err.message
          : "Update could not be confirmed. Review refreshed store details before retrying."
      );

      onRefresh?.();

    } finally {
      lock.current = false;

      if (isCurrent()) {
        setSaving(false);
      }
    }
  }

  return {
    editingStore,
    saving,
    error,
    notice,
    openEdit,
    closeEdit,
    saveProfile,
    clearNotice: () => setNotice("")
  };
}
