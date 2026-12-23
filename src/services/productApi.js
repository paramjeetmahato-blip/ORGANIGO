import { catalogHeaders } from "../utils/deliveryZones";
import API_BASE_URL from "./api";
import { catalogEvent, catalogKey } from "../utils/storeCatalog";

let pendingRequest = null;
let pendingLocation;

export function invalidatePublicProducts() {
  pendingRequest = null;
}

if (typeof window !== "undefined") {
  window.addEventListener(
    catalogEvent,
    invalidatePublicProducts
  );

  window.addEventListener("storage", event => {
    if (event.key === catalogKey) {
      invalidatePublicProducts();
    }
  });
}

export function fetchPublicProducts(storeId = null) {
  const headers=catalogHeaders();
  const key=JSON.stringify([headers,storeId]);
  const params=new URLSearchParams();
  if (!Object.keys(headers).length) params.set("browse","chaibasa");
  if (storeId) params.set("storeId",storeId);
  if (pendingRequest && pendingLocation===key) return pendingRequest;
  pendingLocation=key;

  const request = fetch(
    `${API_BASE_URL}/api/products${params.size ? "?" + params.toString() : ""}`, {headers,cache:"no-store"}
  )
    .then(async response => {
      if (!response.ok) {
        throw new Error("Unable to load products.");
      }

      const data = await response.json();

      const products = Array.isArray(data)
        ? data
        : data?.products ?? data?.data;

      if (!Array.isArray(products)) {
        throw new Error("Invalid product response.");
      }

      return products;
    })
    .finally(() => {
      if (pendingRequest === request) {
        pendingRequest = null;
      }
    });

  pendingRequest = request;
  return request;
}
