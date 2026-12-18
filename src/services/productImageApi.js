import API_BASE_URL from "./api";
import { getToken } from "../utils/auth";

export async function imageLibraryRequest(
  endpoint = "",
  { method = "GET", body, branchId, signal } = {}
) {
  const response = await fetch(
    API_BASE_URL + "/api/product-images" + endpoint,
    {
      method,
      signal,
      cache: "no-store",
      headers: {
        Authorization: "Bearer " + getToken(),
        ...(body !== undefined
          ? { "Content-Type": "application/json" }
          : {}),
        ...(branchId
          ? { "X-Store-Id": branchId }
          : {})
      },
      ...(body !== undefined
        ? { body: JSON.stringify(body) }
        : {})
    }
  );

  const data = await response.json();

  if (!response.ok || !data.success) {
    throw new Error(data.message || "Image library request failed.");
  }

  return data;
}

export async function findProductImages(name, branchId, signal) {
  const data = await imageLibraryRequest(
    "/match?name=" + encodeURIComponent(name),
    { branchId, signal }
  );

  return data.product || null;
}
