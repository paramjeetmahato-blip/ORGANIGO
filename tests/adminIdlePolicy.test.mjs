import test from "node:test";
import assert from "node:assert/strict";

import {
  IDLE_TIMEOUT_MS,
  WARNING_BEFORE_MS,
  getIdleState,
  canTrackAdminActivity
} from "../src/admin/features/security/utils/adminIdlePolicy.mjs";

const start = 1000000;

test("Idle timeout is fifteen minutes", () => {
  assert.equal(IDLE_TIMEOUT_MS, 900000);
});

test("Warning starts one minute before expiry", () => {
  assert.equal(WARNING_BEFORE_MS, 60000);
});

test("Fresh session remains active", () => {
  assert.equal(getIdleState(start, start).status, "active");
});

test("Session remains active before fourteen minutes", () => {
  assert.equal(
    getIdleState(start, start + 839999).status,
    "active"
  );
});

test("Warning appears after fourteen minutes", () => {
  const result = getIdleState(start, start + 840000);
  assert.equal(result.status, "warning");
  assert.equal(result.remainingMs, 60000);
});

test("Session expires after fifteen minutes", () => {
  const result = getIdleState(start, start + 900000);
  assert.equal(result.status, "expired");
  assert.equal(result.remainingMs, 0);
});

test("Returning after long inactivity remains expired", () => {
  assert.equal(
    getIdleState(start, start + 3600000).status,
    "expired"
  );
});

test("Invalid activity timestamp fails safely", () => {
  assert.equal(
    getIdleState(NaN, start).status,
    "expired"
  );
});

test("Future activity timestamp fails safely", () => {
  assert.equal(
    getIdleState(start + 1000, start).status,
    "expired"
  );
});

test("Authenticated administrators use idle policy", () => {
  assert.equal(
    canTrackAdminActivity("superadmin", "token"),
    true
  );


  assert.equal(
    canTrackAdminActivity("admin", "token"),
    true
  );

  assert.equal(
    canTrackAdminActivity("admin", null),
    false
  );

  for (const role of ["customer", "rider"]) {
    assert.equal(
      canTrackAdminActivity(role, "token"),
      false
    );
  }

  assert.equal(
    canTrackAdminActivity("superadmin", null),
    false
  );
});
