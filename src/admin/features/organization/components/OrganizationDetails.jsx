import { useEffect, useRef } from "react";

export default function OrganizationDetails({
  organization,
  loading,
  error,
  onClose,
  onEdit
}) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;

    if (dialog && !dialog.open) {
      dialog.showModal();
    }

    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);

  const org = organization;

  const fields = org ? [
    ["Organization code", org.organizationCode],
    ["Business name", org.businessName],
    ["Legal name", org.legalName],
    ["Business type", org.businessType],
    ["Platform type", org.platformType],
    ["Owner", org.ownerId?.name],
    ["Owner phone", org.ownerId?.phone],
    ["Owner email", org.ownerId?.email],
    ["Business phone", org.phone],
    ["Business email", org.email],
    ["Address", org.address?.addressLine],
    ["City", org.address?.city],
    ["District", org.address?.district],
    ["State", org.address?.state],
    ["Pincode", org.address?.pincode],
    ["Country", org.address?.country],
    ["Approval status", org.approvalStatus],
    ["Account", org.isActive ? "Active" : "Inactive"],
    ["Marketplace", org.marketplaceEnabled ? "Enabled" : "Disabled"],
    ["Online store", org.onlineStoreEnabled ? "Enabled" : "Disabled"]
  ] : [];

  return (
    <dialog
      ref={dialogRef}
      className="og-org-dialog"
      aria-labelledby="og-org-detail-title"
      onCancel={event => {
        event.preventDefault();
        onClose();
      }}
    >
      <header className="og-org-dialog-header">
        <div>
          <h2 id="og-org-detail-title">Organization details</h2>
          <p>Registered business information</p>
        </div>

        {org && !loading && !error && (
          <button
            type="button"
            className="og-org-button og-org-primary"
            disabled={!org.updatedAt}
            onClick={() => onEdit(org)}
          >
            Edit profile
          </button>
        )}

        <button
          type="button"
          className="og-org-button"
          onClick={onClose}
          autoFocus
        >
          Close
        </button>
      </header>

      {loading && <p role="status">Loading details...</p>}
      {error && <p role="alert">{error}</p>}

      {!loading && !error && org && (
        <dl className="og-org-detail-grid">
          {fields.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value || "—"}</dd>
            </div>
          ))}
        </dl>
      )}
    </dialog>
  );
}
