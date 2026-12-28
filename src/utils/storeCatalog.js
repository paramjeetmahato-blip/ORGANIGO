import {department, modeFor} from "./entry.mjs";
export function shelfFor(name="", configured, service = serviceFor(name)) {
  const assigned = department("/", configured);
  if (assigned) return assigned.name;
  const key = name.trim().replace(/[-_ ]+/g, " ");
  if (/^(?:(?:fresh|fruit|vegetable) )?(?:salads?(?: (?:&|and) juices?)?|juices?|peeled (?:fruits?|vegetables?))$/i.test(key)
      || (key === "All" && service === "Juices & Beverages")) return "Fresh";
  return modeFor(key, service);
}

export function visibleListings(products, mobile) {
  const device = mobile ? "Mobile" : "Desktop";
  return products.filter(p => p.isActive !== false && Number(p.stock) > 0 &&
    (!p.homepage || p.homepage === "Both" || p.homepage === device));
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
