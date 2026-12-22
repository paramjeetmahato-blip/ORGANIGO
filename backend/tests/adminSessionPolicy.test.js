const test = require("node:test");
const assert = require("node:assert/strict");

const {
  MAX_SESSION_MS,
  IDLE_TIMEOUT_MS,
  generateSessionId,
  createSessionWindow,
  isSessionActive
} = require("../utils/adminSessionPolicy");

const now = Date.now();

test("Session IDs are unique and cryptographically generated", () => {
  const ids = Array.from({ length: 100 }, generateSessionId);
  assert.equal(new Set(ids).size, 100);
  assert.ok(ids.every(id => /^[a-f0-9]{64}$/.test(id)));
});

test("New session expires after eight hours", () => {
  const session = createSessionWindow(now);
  assert.equal(session.expiresAt.getTime() - now, MAX_SESSION_MS);
});

test("Active session is accepted", () => {
  assert.equal(isSessionActive(createSessionWindow(now), now), true);
});

test("Idle session expires after fifteen minutes", () => {
  assert.equal(
    isSessionActive(createSessionWindow(now), now + IDLE_TIMEOUT_MS),
    false
  );
});

test("Revoked session is rejected", () => {
  assert.equal(isSessionActive({
    ...createSessionWindow(now),
    revokedAt: new Date(now)
  }, now), false);
});

test("Absolute session expiry cannot be extended by activity", () => {
  assert.equal(isSessionActive({
    ...createSessionWindow(now),
    lastActivityAt: new Date(now + MAX_SESSION_MS)
  }, now + MAX_SESSION_MS), false);
});

test("Missing session is rejected", () => {
  assert.equal(isSessionActive(null, now), false);
});

test("Invalid session timestamps are rejected", () => {
  assert.equal(isSessionActive({
    expiresAt: "invalid",
    lastActivityAt: "invalid"
  }, now), false);
});

test("Future activity timestamp is rejected", () => {
  assert.equal(isSessionActive({
    ...createSessionWindow(now),
    lastActivityAt: new Date(now + 1000)
  }, now), false);
});
