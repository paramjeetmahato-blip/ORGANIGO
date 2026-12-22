import { useState, useEffect, useRef } from "react";

import {
  BUSINESS_TYPES,
  createProfileForm,
  buildProfileUpdate
} from "../utils/organizationProfile.mjs";

export default function OrganizationProfileEdit({
  organization,
  busy,
  error,
  onSave,
  onCancel
}) {
  const dialogRef = useRef(null);

  const [form, setForm] = useState(
    () => createProfileForm(organization)
  );

  const [localError, setLocalError] = useState("");

  useEffect(() => {
    const dialog = dialogRef.current;

    if (dialog && !dialog.open) {
      dialog.showModal();
    }

    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);

  function change(field, value) {
    setForm(previous => ({
      ...previous,
      [field]: value
    }));
  }

  function changeAddress(field, value) {
    setForm(previous => ({
      ...previous,
      address: {
        ...previous.address,
        [field]: value
      }
    }));
  }

  function submit(event) {
    event.preventDefault();

    if (busy) return;

    setLocalError("");

    try {
      const payload = buildProfileUpdate(
        organization,
        form
      );

      if (!payload) {
        setLocalError("No profile changes detected.");
        return;
      }

      onSave(payload);

    } catch (err) {
      setLocalError(err.message);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="og-org-dialog og-org-profile"
      aria-labelledby="og-org-profile-title"
      onCancel={event => {
        event.preventDefault();
        if (!busy) onCancel();
      }}
    >
      <h2 id="og-org-profile-title">
        Edit organization profile
      </h2>

      <form onSubmit={submit}>
        <fieldset disabled={busy}>

          <h3>Business information</h3>

          <div className="og-org-profile-grid">
            <label>
              Business name
              <input
                required
                maxLength={150}
                value={form.businessName}
                onChange={event =>
                  change("businessName", event.target.value)
                }
              />
            </label>

            <label>
              Legal name
              <input
                maxLength={200}
                value={form.legalName}
                onChange={event =>
                  change("legalName", event.target.value)
                }
              />
            </label>

            <label>
              Business type
              <select
                value={form.businessType}
                onChange={event =>
                  change("businessType", event.target.value)
                }
              >
                {BUSINESS_TYPES.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Organization code
              <input
                value={organization.organizationCode || ""}
                readOnly
              />
            </label>
          </div>

          <h3>Contact information</h3>

          <div className="og-org-profile-grid">
            <label>
              Business phone
              <input
                type="tel"
                inputMode="numeric"
                maxLength={10}
                pattern="[6-9][0-9]{9}"
                value={form.phone}
                onChange={event =>
                  change("phone", event.target.value)
                }
              />
            </label>

            <label>
              Business email
              <input
                type="email"
                maxLength={254}
                value={form.email}
                onChange={event =>
                  change("email", event.target.value)
                }
              />
            </label>
          </div>

          <h3>Registered address</h3>

          <label>
            Address
            <textarea
              rows={3}
              maxLength={300}
              value={form.address.addressLine}
              onChange={event =>
                changeAddress(
                  "addressLine",
                  event.target.value
                )
              }
            />
          </label>

          <div className="og-org-profile-grid">
            {[
              ["city", "City"],
              ["district", "District"],
              ["state", "State"],
              ["pincode", "Pincode"]
            ].map(([field, label]) => (
              <label key={field}>
                {label}

                <input
                  maxLength={field === "pincode" ? 6 : 100}
                  inputMode={
                    field === "pincode" ? "numeric" : "text"
                  }
                  pattern={
                    field === "pincode"
                      ? "[1-9][0-9]{5}"
                      : undefined
                  }
                  value={form.address[field]}
                  onChange={event =>
                    changeAddress(field, event.target.value)
                  }
                />
              </label>
            ))}

            <label>
              Country
              <input
                value={organization.address?.country || "India"}
                readOnly
              />
            </label>
          </div>

        </fieldset>

        {(localError || error) && (
          <p className="og-org-error" role="alert">
            {error || localError}
          </p>
        )}

        <div className="og-org-confirm-buttons">
          <button
            type="button"
            className="og-org-button"
            disabled={busy}
            onClick={onCancel}
          >
            Cancel
          </button>

          <button
            type="submit"
            className="og-org-button og-org-primary"
            disabled={busy}
          >
            {busy ? "Saving..." : "Save changes"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
