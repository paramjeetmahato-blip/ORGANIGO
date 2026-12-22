import {
  getOrganizationActions,
  ACTION_LABELS
} from "../utils/organizationActions.mjs";

export default function OrganizationTable({
  organizations = [],
  onView,
  onAction,
  busy = false
}) {
  if (!organizations.length) {
    return (
      <div className="og-org-empty">
        <h3>No organizations found</h3>
        <p>No records match the selected filters.</p>
      </div>
    );
  }

  return (
    <div className="og-org-table-wrap">
      <table className="og-org-table">
        <thead>
          <tr>
            <th>Organization</th>
            <th>Owner</th>
            <th>Location</th>
            <th>Platform</th>
            <th>Approval status</th>
            <th>Account</th>
            <th>Action</th>
          </tr>
        </thead>

        <tbody>
          {organizations.map(org => (
            <tr key={org._id}>
              <td>
                <strong>{org.businessName || "Unnamed"}</strong>
                <small>{org.organizationCode || "—"}</small>
              </td>

              <td>{org.ownerId?.name || "—"}</td>

              <td>
                {[
                  org.address?.city,
                  org.address?.state
                ].filter(Boolean).join(", ") || "—"}
              </td>

              <td>{org.platformType || "—"}</td>

              <td>
                <span className={
                  "og-org-status " +
                  String(org.approvalStatus || "").toLowerCase()
                }>
                  {org.approvalStatus || "UNKNOWN"}
                </span>
              </td>

              <td>
                {org.isActive === true ? "Active" : "Inactive"}
              </td>

              <td>
                <button
                  type="button"
                  className="og-org-button"
                  onClick={() => onView(org._id)}
                >
                  View details
                </button>

                {getOrganizationActions(org.approvalStatus).map(action => (
                  <button
                    key={action}
                    type="button"
                    disabled={busy}
                    className={
                      "og-org-button og-org-action " +
                      (
                        action === "suspend" || action === "reject"
                          ? "og-org-danger"
                          : "og-org-primary"
                      )
                    }
                    onClick={() => onAction(org, action)}
                  >
                    {ACTION_LABELS[action]}
                  </button>
                ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
