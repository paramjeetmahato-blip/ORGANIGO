import {
  summarizeOrganizations
} from "../utils/organizationFilters.mjs";

export default function OrganizationStats({
  organizations = [],
  loading = false
}) {
  const summary = summarizeOrganizations(organizations);

  const cards = [
    ["Total organizations", summary.total, "total"],
    ["Approved", summary.approved, "approved"],
    ["Pending approval", summary.pending, "pending"],
    ["Rejected", summary.rejected, "rejected"],
    ["Suspended", summary.suspended, "suspended"]
  ];

  return (
    <div className="og-org-stats">
      {cards.map(([label, value, status]) => (
        <article
          className={"og-org-stat " + status}
          key={status}
        >
          <small>{label}</small>
          <strong>{loading ? "—" : value}</strong>
        </article>
      ))}
    </div>
  );
}
