import { catalogHeaders } from "../utils/deliveryZones";
import API_BASE_URL from "./api";
import { makePublicReadGate } from "./publicReadGate.mjs";
import { catalogEvent, catalogKey } from "../utils/storeCatalog";

/* ORGANIGO V14.6A SMART PRODUCT CACHE */

const CACHE_TTL = 30_000;
const MAX_CACHE_ENTRIES = 20;

const cache = new Map();
const pending = new Map();
const metadataCache = new Map();
const metadataPending = new Map();
const publicGate = makePublicReadGate();

let generation = 0;

function requestContext(storeId = null) {
  const headers = catalogHeaders();

  const key = JSON.stringify([
    API_BASE_URL,
    Object.entries(headers).sort(([a], [b]) =>
      a.localeCompare(b)
    ),
    storeId || null
  ]);

  return { headers, key };
}

export function invalidatePublicProducts() {
  generation++;
  cache.clear();
  pending.clear();
  metadataCache.clear();
  metadataPending.clear();
}

export function readCachedPublicProducts(storeId = null) {
  const { key } = requestContext(storeId);
  const entry = cache.get(key);

  if (!entry || Date.now() - entry.time >= CACHE_TTL) {
    return null;
  }

  return entry.products;
}

function rememberProducts(key, products) {
  cache.delete(key);

  cache.set(key, {
    products,
    time: Date.now()
  });

  while (cache.size > MAX_CACHE_ENTRIES) {
    cache.delete(cache.keys().next().value);
  }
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

// V146S_SAFE_PRODUCT_RETRY

async function fetchCatalogue(
  url,headers,isCurrent
){
  for(let attempt=0;attempt<2;attempt++){

    if(!isCurrent()){
      throw new DOMException(
        "Catalogue context changed.",
        "AbortError"
      );
    }

    publicGate.check();
    let response;

    try{
      response=await fetch(url,{
        headers,
        cache:"no-store",
        signal:AbortSignal.timeout(10000)
      });
    }catch(error){

      const retryable=
        error instanceof TypeError ||
        error.name==="TimeoutError";

      if(
        attempt!==0 ||
        !retryable ||
        !isCurrent()
      ){
        throw error;
      }
    }

    if(response){
      publicGate.observe(response);
      if (response.status === 429 || response.status === 503) {
        // A server-requested cooldown wins over retries from other components.
        try { publicGate.check(); }
        catch (error) {
          if (response.body) await response.body.cancel().catch(() => {});
          throw error;
        }
      }

      if(
        attempt!==0 ||
        ![502,503,504].includes(response.status)
      ){
        return response;
      }

      const retryAfter=
        response.headers.get("Retry-After");

      if(retryAfter){
        return response;
      }

      if(response.body){
        await response.body.cancel()
          .catch(()=>{});
      }
    }

    await new Promise(resolve=>
      setTimeout(resolve,500+Math.random()*500)
    );
  }

  throw new Error("Unable to load products.");
}

export function fetchPublicProducts(
  storeId = null,
  { force = false } = {}
) {
  const { headers, key } = requestContext(storeId);

  if (pending.has(key)) {
    return pending.get(key);
  }

  if (!force) {
    const cached = readCachedPublicProducts(storeId);

    if (cached !== null) {
      return Promise.resolve(cached);
    }
  }

  const params = new URLSearchParams();

  if (!Object.keys(headers).length) {
    params.set("browse", "chaibasa");
  }

  if (storeId) {
    params.set("storeId", storeId);
  }

  const currentGeneration = generation;

  const request = fetchCatalogue(
    `${API_BASE_URL}/api/products${
      params.size ? "?" + params.toString() : ""
    }`,
    headers,
    ()=>currentGeneration===generation &&
      requestContext(storeId).key===key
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

      // V146_STALE_RESPONSE_PROTECTION

      if (
        currentGeneration !== generation ||
        requestContext(storeId).key !== key
      ) {
        throw new DOMException(
          "Catalogue context changed.",
          "AbortError"
        );
      }

      rememberProducts(key, products);

      return products;
    })
    .finally(() => {
      if (pending.get(key) === request) {
        pending.delete(key);
      }
    });

  pending.set(key, request);

  return request;
}

// Metadata is shared across Home remounts and periodic catalogue refreshes.
// Scope (including delivery coordinates) is part of the key.
export function fetchPublicMetadata(path, headers = {}, ttl = 60000) {
  const key = JSON.stringify([API_BASE_URL, path, Object.entries(headers).sort()]);
  const entry = metadataCache.get(key);
  if (entry && Date.now() - entry.time < ttl) return Promise.resolve(entry.data);
  if (metadataPending.has(key)) return metadataPending.get(key);
  const currentGeneration = generation;
  const request = fetchCatalogue(API_BASE_URL + "/api" + path, headers,
    () => currentGeneration === generation)
    .then(async response => {
      if (!response.ok) throw new Error("Unable to load store information.");
      const data = await response.json();
      if (currentGeneration !== generation) throw new DOMException("Catalogue changed", "AbortError");
      metadataCache.delete(key);
      metadataCache.set(key, { time: Date.now(), data });
      while (metadataCache.size > MAX_CACHE_ENTRIES) metadataCache.delete(metadataCache.keys().next().value);
      return data;
    })
    .finally(() => {
      if (metadataPending.get(key) === request) metadataPending.delete(key);
    });
  metadataPending.set(key, request);
  return request;
}
