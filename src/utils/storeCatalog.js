import {modeFor} from "./entry.mjs";
export function shelfFor(name="",configured) {
  if (["Fresh","Kitchen","Mart"].includes(configured)) return configured;
  return modeFor(name,serviceFor(name));
}
export function serviceFor(category) {
  const key = category.toLowerCase().replace(/[-_]+/g, " ");
  if (/\btiffins?\b/.test(key)) return "School Tiffin";
  if (/\b(fresh cut|pre cut|cut fruits?|cut vegetables?)\b/.test(key) || key === "salads") return "Fresh Cut & Salads";
  if (key === "salads & juices" || key === "juices & beverages" || key === "juice") return "Juices & Beverages";
  if (/\bsalads?\b/.test(key)) return "Fresh Cut & Salads";
  return "Grocery";
}

export const catalogEvent = "organigoProductsUpdated";
export const catalogKey = "organigoCatalogChanged";

export function notifyCatalogChange() {
  window.dispatchEvent(new Event(catalogEvent));
  try {
    localStorage.setItem(catalogKey, String(Date.now()));
  } catch {
    // Browsers with storage disabled refresh on the next page visit.
  }
}
