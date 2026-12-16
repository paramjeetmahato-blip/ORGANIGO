import { catalogKey } from "../utils/storeCatalog";

// Only cache public category navigation. The live request always refreshes it.
const key = api => "organigo:nav:v1:" + api;

export function readCategories(api) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key(api)));
    if (saved?.expires > Date.now() && saved.version === localStorage.getItem(catalogKey)
      && Array.isArray(saved.items) && saved.items.every(item => typeof item?.name === "string")) {
      return saved.items;
    }
  } catch { /* Storage may be unavailable. */ }
  return [];
}

export function rememberCategories(api, items) {
  try {
    const data = JSON.stringify({
      items, version: localStorage.getItem(catalogKey), expires: Date.now() + 300000,
    });
    if (data.length <= 200000) sessionStorage.setItem(key(api), data);
    else sessionStorage.removeItem(key(api));
  } catch { /* Live categories remain available without storage. */ }
}
