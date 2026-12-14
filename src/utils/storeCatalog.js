export function serviceFor(category) {
  const key = category.toLowerCase().replace(/[-_]+/g, " ");
  if (/\btiffins?\b/.test(key)) return "School Tiffin";
  if (/\b(fresh cut|pre cut|cut fruits?|cut vegetables?)\b/.test(key)) return "Fresh Cut";
  if (/\b(salads?|juices?)\b/.test(key)) return "Salads & Juices";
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
