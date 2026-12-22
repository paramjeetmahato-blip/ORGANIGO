import API from "../../../../services/api";

const SESSION_URL = API + "/api/auth/admin-session";

export const ACTIVITY_SYNC_INTERVAL_MS = 60000;

export async function verifyAdminSession(token, signal) {
  if (!token) return "expired";

  const response = await fetch(SESSION_URL, {
    method: "GET",
    cache: "no-store",
    headers: {
      Authorization: "Bearer " + token
    },
    signal: signal
      ? AbortSignal.any([
          signal,
          AbortSignal.timeout(10000)
        ])
      : AbortSignal.timeout(10000)
  });

  if (response.status === 401 || response.status === 403) {
    return "expired";
  }

  if (!response.ok) {
    throw new Error("Session verification unavailable");
  }

  const data = await response.json();

  if (data.success !== true || data.active !== true) {
    throw new Error("Session could not be verified");
  }

  return "active";
}

export async function revokeCurrentAdminSession(token) {
  if (!token) return false;

  const response = await fetch(SESSION_URL + "/logout", {
    method: "POST",
    cache: "no-store",
    headers: {
      Authorization: "Bearer " + token
    },
    signal: AbortSignal.timeout(10000)
  });

  if (response.status === 401) {
    return false;
  }

  if (!response.ok) {
    throw new Error("Session revocation unavailable");
  }

  const data = await response.json();

  return data.success === true;
}
