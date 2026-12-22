const TRANSITIONS = Object.freeze({
  approve: Object.freeze({
    from: "PENDING",
    to: "APPROVED",
    isActive: true,
    event: "ORGANIZATION_APPROVED",
    severity: "INFO"
  }),

  reject: Object.freeze({
    from: "PENDING",
    to: "REJECTED",
    isActive: false,
    event: "ORGANIZATION_REJECTED",
    severity: "WARNING"
  }),

  suspend: Object.freeze({
    from: "APPROVED",
    to: "SUSPENDED",
    isActive: false,
    event: "ORGANIZATION_SUSPENDED",
    severity: "CRITICAL"
  }),

  reactivate: Object.freeze({
    from: "SUSPENDED",
    to: "APPROVED",
    isActive: true,
    event: "ORGANIZATION_REACTIVATED",
    severity: "WARNING"
  })
});

function getOrganizationTransition(action) {
  if (
    typeof action !== "string" ||
    !Object.hasOwn(TRANSITIONS, action)
  ) {
    return null;
  }

  return TRANSITIONS[action];
}

function canTransitionOrganization(status, action) {
  const transition = getOrganizationTransition(action);

  return Boolean(
    transition && transition.from === status
  );
}

module.exports = {
  getOrganizationTransition,
  canTransitionOrganization
};
