import API_BASE_URL from "./api";
import { getToken } from "../utils/auth";

async function request(path = "", options = {}) {
  const token = getToken();

  if (!token) {
    throw new Error("Please login first.");
  }

  const response = await fetch(
    `${API_BASE_URL}/api/notifications${path}`,
    {
      method: options.method || "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json"
      },
      cache: "no-store",
      signal: options.signal
    }
  );

  if (response.status === 401) {
    throw new Error("Login session expired.");
  }

  if (response.status === 403) {
    throw new Error("Notification access denied.");
  }

  if (response.status === 429) {
    throw new Error("Too many requests. Try again later.");
  }

  if (!response.ok) {
    throw new Error("Unable to process notifications.");
  }

  const data = await response.json();

  if (!data.success) {
    throw new Error("Notification request failed.");
  }

  return data;
}

export function getNotifications({ signal } = {}) {
  return request("?limit=50", { signal });
}

export function markNotificationRead(id, { signal } = {}) {
  if (
    typeof id !== "string" ||
    !/^[a-fA-F0-9]{24}$/.test(id)
  ) {
    throw new Error("Invalid notification ID.");
  }

  return request(`/${id}/read`, {
    method: "PATCH",
    signal
  });
}

export function markAllNotificationsRead({ signal } = {}) {
  return request("/read-all", {
    method: "PATCH",
    signal
  });
}
