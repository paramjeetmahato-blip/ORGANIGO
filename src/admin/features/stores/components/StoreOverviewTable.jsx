const TYPE_LABELS = {
  OWN: "Own store",
  FRANCHISE: "Franchise",
  PARTNER: "Partner"
};

export default function StoreOverviewTable({ stores, onView }) {
  if (!stores.length) {
    return (
      <div className="og-store-empty">
        <h3>No stores found</h3>
        <p>Try changing the search or filters.</p>
      </div>
    );
  }

  return (
    <div className="og-store-table-scroll">
      <table className="og-store-table">
        <thead>
          <tr>
            <th>Store</th>
            <th>Organization</th>
            <th>Location</th>
            <th>Store type</th>
            <th>Delivery radius</th>
            <th>Store status</th>
            <th>Actions</th>
          </tr>
        </thead>

        <tbody>
          {stores.map(store => {
            const organization = store.organizationId;

            const location = [
              store.address?.city,
              store.address?.state
            ].filter(Boolean).join(", ");

            return (
              <tr key={store._id}>
                <td>
                  <strong>{store.branchName}</strong>
                  <small>{store.branchCode}</small>
                </td>

                <td>
                  <strong>
                    {organization?.businessName || "Unavailable"}
                  </strong>

                  <small>
                    {organization?.approvalStatus || "Unknown"}
                    {organization?.isActive === false
                      ? " · Inactive"
                      : ""}
                  </small>
                </td>

                <td>{location || "—"}</td>

                <td>
                  {TYPE_LABELS[store.branchType] ||
                    store.branchType ||
                    "—"}
                </td>

                <td>
                  {Number.isFinite(store.deliveryRadiusKm)
                    ? store.deliveryRadiusKm + " km"
                    : "—"}
                </td>

                <td>
                  <span className={
                    "og-store-status " +
                    (store.isActive === true
                      ? "is-active"
                      : "is-inactive")
                  }>
                    {store.isActive === true
                      ? "Active"
                      : "Inactive"}
                  </span>

                  {store.isDefault && (
                    <small>Default branch</small>
                  )}
                </td>
                <td>
                  <button
                    type="button"
                    onClick={() => onView(store._id)}
                  >
                    View details
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
