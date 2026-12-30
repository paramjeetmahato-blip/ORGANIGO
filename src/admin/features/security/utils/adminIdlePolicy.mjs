export const IDLE_TIMEOUT_MS = 15 * 60 * 1000;
export const WARNING_BEFORE_MS = 60 * 1000;

export function getIdleState(lastActivityAt, now = Date.now()) {
  if (
    !Number.isFinite(lastActivityAt) ||
    !Number.isFinite(now) ||
    lastActivityAt > now
  ) {
    return {
      status: "expired",
      remainingMs: 0
    };
  }

  const remainingMs = Math.max(
    0,
    IDLE_TIMEOUT_MS - (now - lastActivityAt)
  );

  return {
    status:
      remainingMs === 0
        ? "expired"
        : remainingMs <= WARNING_BEFORE_MS
          ? "warning"
          : "active",
    remainingMs
  };
}

export function canTrackAdminActivity(role, token) {
  return ["superadmin", "admin"].includes(role) &&
    typeof token === "string" &&
    token.length > 0;
}
