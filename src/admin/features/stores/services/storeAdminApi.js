import API_BASE_URL from "../../../../services/api";
import { getToken } from "../../../../utils/auth";

const API = API_BASE_URL + "/api/store-admins";

export class StoreApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "StoreApiError";
    this.status = status;
  }
}

export async function request(
  path = "",
  method = "GET",
  body
) {
  const token = getToken();

  if (!token) {
    throw new StoreApiError(
      "Please sign in again.",
      401
    );
  }

  const response = await fetch(API + path, {
    method,
    cache: "no-store",
    signal: AbortSignal.timeout(15000),

    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json"
    },

    ...(body !== undefined
      ? { body: JSON.stringify(body) }
      : {})
  });

  if (getToken() !== token) {
    throw new StoreApiError(
      "Your session has changed.",
      401
    );
  }

  let data;

  try {
    data = await response.json();
  } catch {
    throw new StoreApiError(
      "Invalid server response.",
      response.status
    );
  }

  if (getToken() !== token) {
    throw new StoreApiError(
      "Your session has changed.",
      401
    );
  }

  if (!response.ok || !data?.success) {
    throw new StoreApiError(
      data?.message || "Request failed.",
      response.status
    );
  }

  return data;
}

export async function getStoreOverview({
  page = 1,
  limit = 25,
  type = "ALL",
  status = "ALL",
  search = ""
} = {}) {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
    type,
    status,
    search
  });

  const data = await request(
    "/overview?" + params.toString()
  );

  if (
    !Array.isArray(data.stores) ||
    !data.statistics ||
    !data.pagination
  ) {
    throw new Error("Invalid store overview response.");
  }

  return data;
}


export async function getStoreDetails(id) {
  if (
    typeof id !== "string" ||
    !/^[a-f0-9]{24}$/i.test(id)
  ) {
    throw new StoreApiError("Invalid store ID.", 400);
  }

  const data = await request(
    "/stores/" + encodeURIComponent(id)
  );

  if (
    !data.store ||
    typeof data.store !== "object" ||
    Array.isArray(data.store)
  ) {
    throw new Error("Invalid store details response.");
  }

  return data.store;
}


export async function saveStoreProfile(id, profile) {
  if (
    typeof id !== "string" ||
    !/^[a-f0-9]{24}$/i.test(id)
  ) {
    throw new StoreApiError("Invalid store ID.", 400);
  }

  return request(
    "/stores/" + encodeURIComponent(id) + "/profile",
    "PATCH",
    profile
  );
}
