import { useEffect, useRef, useState } from "react";

import Icon from "../../../components/Icon";

import {
  createStoreProfileForm,
  buildStoreProfileUpdate
} from "../utils/storeProfile.mjs";

import "../styles/StoreProfileEdit.css";

const CONTACT_FIELDS = [
  { key: "branchName", label: "Store name", max: 150, required: true },
  { key: "phone", label: "Mobile number", max: 10, type: "tel", pattern: "[6-9][0-9]{9}" },
  { key: "email", label: "Email address", max: 254, type: "email" }
];

const ADDRESS_FIELDS = [
  { key: "addressLine", label: "Street address", max: 300 },
  { key: "landmark", label: "Landmark", max: 150 },
  { key: "city", label: "City", max: 100 },
  { key: "district", label: "District", max: 100 },
  { key: "state", label: "State", max: 100 },
  { key: "pincode", label: "Pincode", max: 6, pattern: "[1-9][0-9]{5}" }
];

export default function StoreProfileEdit({
  store,
  saving = false,
  error = "",
  onClose,
  onSave
}) {
  const dialogRef = useRef(null);

  const [form, setForm] = useState(
    () => createStoreProfileForm(store)
  );

  const [localError, setLocalError] = useState("");

  const addressLocked =
    store.marketplaceEnabled !== false;

  useEffect(() => {
    const dialog = dialogRef.current;

    if (dialog && !dialog.open) {
      dialog.showModal();
    }

    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);

  function changeField(key, value, address = false) {
    setLocalError("");

    setForm(previous => address
      ? {
          ...previous,
          address: {
            ...previous.address,
            [key]: value
          }
        }
      : {
          ...previous,
          [key]: value
        }
    );
  }

  function submit(event) {
    event.preventDefault();

    if (saving) return;

    try {
      const payload =
        buildStoreProfileUpdate(store, form);

      if (!payload) {
        setLocalError("No changes to save.");
        return;
      }

      setLocalError("");
      onSave(payload);

    } catch (err) {
      setLocalError(err.message);
    }
  }

  function renderField(field, address = false) {
    return (
      <label
        key={field.key}
        className="og-profile-field"
      >
        <span>
          {field.label}
          {field.required ? " *" : ""}
        </span>

        <input
          type={field.type || "text"}
          value={
            address
              ? form.address[field.key]
              : form[field.key]
          }
          maxLength={field.max}
          required={field.required || false}
          pattern={field.pattern}
          disabled={saving || (address && addressLocked)}
          onChange={event =>
            changeField(
              field.key,
              event.target.value,
              address
            )
          }
        />
      </label>
    );
  }

  return (
    <dialog
      ref={dialogRef}
      className="og-profile-dialog"
      aria-labelledby="og-profile-title"
      onCancel={event => {
        event.preventDefault();
        if (!saving) onClose();
      }}
    >
      <form onSubmit={submit}>
        <header className="og-profile-header">
          <div>
            <h2 id="og-profile-title">
              Edit store profile
            </h2>
            <p>Manage business and contact information</p>
          </div>

          <button
            type="button"
            className="og-profile-close"
            aria-label="Close edit profile"
            disabled={saving}
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
        </header>

        <div className="og-profile-body">

          <section>
            <h3>Business information</h3>

            {renderField(CONTACT_FIELDS[0])}

            <label className="og-profile-field">
              <span>Store code (read only)</span>
              <input
                value={store.branchCode || ""}
                readOnly
              />
            </label>

            <label className="og-profile-field">
              <span>Organization (read only)</span>
              <input
                value={
                  store.organizationId?.businessName || ""
                }
                readOnly
              />
            </label>
          </section>

          <section>
            <h3>Contact information</h3>

            <div className="og-profile-grid">
              {CONTACT_FIELDS.slice(1).map(
                field => renderField(field)
              )}
            </div>
          </section>

          <section>
            <h3>Address information</h3>

            {addressLocked && (
              <p className="og-profile-notice">
                Address editing is locked while marketplace
                delivery is enabled. Manage delivery
                configuration separately.
              </p>
            )}

            {renderField(ADDRESS_FIELDS[0], true)}
            {renderField(ADDRESS_FIELDS[1], true)}

            <div className="og-profile-grid">
              {ADDRESS_FIELDS.slice(2).map(
                field => renderField(field, true)
              )}
            </div>
          </section>

          {(localError || error) && (
            <p
              className="og-profile-error"
              role="alert"
            >
              {localError || error}
            </p>
          )}

        </div>

        <footer className="og-profile-footer">
          <button
            type="button"
            className="og-profile-cancel"
            disabled={saving}
            onClick={onClose}
          >
            Cancel
          </button>

          <button
            type="submit"
            className="og-profile-save"
            disabled={saving}
          >
            {saving ? "Saving..." : "Save changes"}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
