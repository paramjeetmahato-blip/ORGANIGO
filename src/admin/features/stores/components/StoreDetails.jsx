import { useEffect, useRef } from "react";
import Icon from "../../../components/Icon";
import "../styles/StoreDetails.css";

function display(value) {
  return value === null ||
    value === undefined ||
    value === ""
    ? "Not provided"
    : String(value);
}

function booleanLabel(value, yes, no) {
  return value === true
    ? yes
    : value === false
      ? no
      : "Unknown";
}

function formatDate(value) {
  if (!value) return "Not available";

  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) {
    return "Not available";
  }

  return date.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short"
  });
}

function DetailsSection({ title, icon, fields }) {
  return (
    <section className="og-store-detail-section">
      <h3>
        <Icon name={icon} />
        {title}
      </h3>

      <dl className="og-store-detail-grid">
        {fields.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{display(value)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export default function StoreDetails({
  store,
  loading,
  error,
  onClose,
  onRetry,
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

  const organization = store?.organizationId;
  const address = store?.address || {};
  const location = store?.location || {};

  const hasLocation =
    Number.isFinite(location.latitude) &&
    Number.isFinite(location.longitude) &&
    Math.abs(location.latitude) <= 90 &&
    Math.abs(location.longitude) <= 180;

  const mapUrl = hasLocation
    ? "https://www.google.com/maps/search/?api=1&query=" +
      encodeURIComponent(
        location.latitude + "," + location.longitude
      )
    : null;

  return (
    <dialog
      ref={dialogRef}
      className="og-store-detail-dialog"
      aria-labelledby="og-store-detail-title"
      onCancel={event => {
        event.preventDefault();
        onClose();
      }}
    >
      <header className="og-store-detail-header">
        <div className="og-store-detail-heading">
          <span className="og-store-detail-icon">
            <Icon name="store" />
          </span>

          <div>
            <h2 id="og-store-detail-title">
              {store?.branchName || "Store details"}
            </h2>
            <p>{store?.branchCode || "Business information"}</p>
          </div>
        </div>

        <button
          type="button"
          aria-label="Close store details"
          className="og-store-detail-close"
          onClick={onClose}
        >
          <Icon name="close" />
        </button>
      </header>

      <div className="og-store-detail-body">

        {loading && (
          <p role="status">Loading store details...</p>
        )}

        {error && (
          <div role="alert" className="og-store-detail-error">
            <p>{error}</p>
            <button type="button" onClick={onRetry}>
              Try again
            </button>
          </div>
        )}

        {!loading && !error && store && (
          <>
            <DetailsSection
              title="Business profile"
              icon="organization"
              fields={[
                ["Store name", store.branchName],
                ["Store code", store.branchCode],
                ["Store type", store.branchType],
                ["Organization", organization?.businessName],
                ["Organization code", organization?.organizationCode],
                ["Management mode", store.managementMode]
              ]}
            />

            <DetailsSection
              title="Contact information"
              icon="store-admins"
              fields={[
                ["Phone number", store.phone],
                ["Email address", store.email]
              ]}
            />

            <DetailsSection
              title="Address and location"
              icon="store"
              fields={[
                ["Address", address.addressLine],
                ["Landmark", address.landmark],
                ["City", address.city],
                ["District", address.district],
                ["State", address.state],
                ["Pincode", address.pincode],
                ["Latitude", location.latitude],
                ["Longitude", location.longitude]
              ]}
            />

            {mapUrl && (
              <a
                className="og-store-map-link"
                href={mapUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Icon name="external" />
                Open in Google Maps
              </a>
            )}

            <DetailsSection
              title="Delivery configuration"
              icon="delivery"
              fields={[
                [
                  "Delivery radius",
                  Number.isFinite(store.deliveryRadiusKm)
                    ? store.deliveryRadiusKm + " km"
                    : null
                ],
                [
                  "Marketplace",
                  booleanLabel(
                    store.marketplaceEnabled,
                    "Enabled",
                    "Disabled"
                  )
                ]
              ]}
            />

            <DetailsSection
              title="Store and organization status"
              icon="security"
              fields={[
                [
                  "Store status",
                  booleanLabel(store.isActive, "Active", "Inactive")
                ],
                [
                  "Default branch",
                  booleanLabel(store.isDefault, "Yes", "No")
                ],
                ["Organization approval", organization?.approvalStatus],
                [
                  "Organization account",
                  booleanLabel(
                    organization?.isActive,
                    "Active",
                    "Inactive"
                  )
                ]
              ]}
            />

            <DetailsSection
              title="Record information"
              icon="clock"
              fields={[
                ["Created on (IST)", formatDate(store.createdAt)],
                ["Last updated (IST)", formatDate(store.updatedAt)]
              ]}
            />
          </>
        )}
      </div>

      <footer className="og-store-detail-footer">
        {store && !loading && !error && onEdit && (
          <button
            type="button"
            className="og-store-edit-button"
            onClick={() => onEdit(store)}
            disabled={!store.updatedAt}
          >
            Edit profile
          </button>
        )}

        <button type="button" onClick={onClose}>
          Close
        </button>
      </footer>
    </dialog>
  );
}
