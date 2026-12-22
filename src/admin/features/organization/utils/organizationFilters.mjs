export const ORGANIZATION_STATUSES = [
  "PENDING",
  "APPROVED",
  "REJECTED",
  "SUSPENDED"
];

export function summarizeOrganizations(organizations = []) {
  const summary = {
    total: organizations.length,
    pending: 0,
    approved: 0,
    rejected: 0,
    suspended: 0
  };

  for (const organization of organizations) {
    switch (organization.approvalStatus) {
      case "PENDING":
        summary.pending++;
        break;
      case "APPROVED":
        summary.approved++;
        break;
      case "REJECTED":
        summary.rejected++;
        break;
      case "SUSPENDED":
        summary.suspended++;
        break;
    }
  }

  return summary;
}

export function filterOrganizations(
  organizations = [],
  status = "ALL",
  query = ""
) {
  const search = String(query).trim().toLowerCase();

  return organizations.filter(organization => {
    if (
      status !== "ALL" &&
      organization.approvalStatus !== status
    ) {
      return false;
    }

    const searchable = [
      organization.organizationCode,
      organization.businessName,
      organization.legalName,
      organization.businessType,
      organization.platformType,
      organization.ownerId?.name,
      organization.address?.city,
      organization.address?.state
    ].filter(Boolean).join(" ").toLowerCase();

    return !search || searchable.includes(search);
  });
}
