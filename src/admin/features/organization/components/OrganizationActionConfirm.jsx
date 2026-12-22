import { useEffect, useRef, useState } from "react";

import {
  ACTION_LABELS,
  ACTION_MESSAGES
} from "../utils/organizationActions.mjs";

export default function OrganizationActionConfirm({
  organization,
  action,
  busy,
  error,
  onConfirm,
  onCancel
}) {
  const dialogRef = useRef(null);
  const [confirmation, setConfirmation] = useState("");

  const sensitive =
    action === "suspend" || action === "reject";

  const code = organization.organizationCode || "";

  const valid = !sensitive || (
    Boolean(code) &&
    confirmation.trim() === code
  );

  useEffect(() => {
    const dialog = dialogRef.current;

    if (dialog && !dialog.open) {
      dialog.showModal();
    }

    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="og-org-dialog og-org-confirm"
      aria-labelledby="og-org-confirm-title"
      onCancel={event => {
        event.preventDefault();
        if (!busy) onCancel();
      }}
    >
      <h2 id="og-org-confirm-title">
        {ACTION_LABELS[action]}?
      </h2>

      <strong>{organization.businessName}</strong>

      <p>{ACTION_MESSAGES[action]}</p>

      {sensitive && (
        <label className="og-org-confirm-field">
          Type organization code: {code || "Unavailable"}

          <input
            value={confirmation}
            disabled={busy}
            autoComplete="off"
            spellCheck={false}
            onChange={event =>
              setConfirmation(event.target.value)
            }
            placeholder="Enter organization code"
          />
        </label>
      )}

      {error && (
        <p className="og-org-error" role="alert">
          {error}
        </p>
      )}

      <div className="og-org-confirm-buttons">
        <button
          type="button"
          className="og-org-button"
          disabled={busy}
          onClick={onCancel}
          autoFocus
        >
          Cancel
        </button>

        <button
          type="button"
          className={
            "og-org-button " +
            (sensitive ? "og-org-danger" : "og-org-primary")
          }
          disabled={busy || !valid}
          onClick={onConfirm}
        >
          {busy ? "Processing..." : "Confirm action"}
        </button>
      </div>
    </dialog>
  );
}
