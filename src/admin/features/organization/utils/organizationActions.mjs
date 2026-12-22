const ACTIONS = Object.freeze({
  PENDING: Object.freeze(["approve", "reject"]),
  APPROVED: Object.freeze(["suspend"]),
  SUSPENDED: Object.freeze(["reactivate"]),
  REJECTED: Object.freeze([])
});

export function getOrganizationActions(status) {
  return Object.hasOwn(ACTIONS, status)
    ? [...ACTIONS[status]]
    : [];
}

export const ACTION_LABELS = Object.freeze({
  approve: "Approve organization",
  reject: "Reject organization",
  suspend: "Suspend organization",
  reactivate: "Reactivate organization"
});

export const ACTION_MESSAGES = Object.freeze({
  approve: "This will approve and activate the organization.",
  reject: "This will reject the application and deactivate the organization.",
  suspend: "This will deactivate the organization and may interrupt store operations.",
  reactivate: "This will restore the organization to approved and active status."
});
