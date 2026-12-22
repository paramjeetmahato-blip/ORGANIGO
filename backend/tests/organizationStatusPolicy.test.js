const test = require("node:test");
const assert = require("node:assert/strict");

const {
  getOrganizationTransition,
  canTransitionOrganization
} = require("../utils/organizationStatusPolicy");

const cases = [
  ["approve", "PENDING", "APPROVED", true],
  ["reject", "PENDING", "REJECTED", false],
  ["suspend", "APPROVED", "SUSPENDED", false],
  ["reactivate", "SUSPENDED", "APPROVED", true]
];

const statuses = [
  "PENDING",
  "APPROVED",
  "REJECTED",
  "SUSPENDED"
];

for (const [action, from, to, active] of cases) {
  test(action + " has correct transition", () => {
    const policy = getOrganizationTransition(action);

    assert.equal(policy.from, from);
    assert.equal(policy.to, to);
    assert.equal(policy.isActive, active);
  });

  for (const status of statuses) {
    test(action + " from " + status, () => {
      assert.equal(
        canTransitionOrganization(status, action),
        status === from
      );
    });
  }
}

test("Unknown action is rejected", () => {
  assert.equal(getOrganizationTransition("delete"), null);
});

test("Prototype properties are rejected", () => {
  assert.equal(getOrganizationTransition("__proto__"), null);
  assert.equal(getOrganizationTransition("constructor"), null);
});

test("Invalid action types are rejected", () => {
  assert.equal(getOrganizationTransition(null), null);
  assert.equal(getOrganizationTransition({}), null);
});

test("Transition policy cannot be modified", () => {
  assert.equal(
    Object.isFrozen(getOrganizationTransition("approve")),
    true
  );
});
