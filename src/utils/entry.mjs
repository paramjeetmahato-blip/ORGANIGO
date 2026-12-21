export function showLanding(location, seen, authenticated) {
  return !seen && !authenticated && location.pathname === "/" &&
    !location.search && !location.hash && !location.state && location.key === "default";
}

export const modes = [
  {name:"Fresh",to:"/fresh",description:"Fruit, vegetables, salads and juices"},
  {name:"Food",to:"/food",description:"Tiffin and prepared meals"},
  {name:"Market",to:"/market",description:"Groceries and household essentials"}
];

export function department(path, legacy) {
  return modes.find(m => m.to === path.toLowerCase().replace(/\/$/, "")) ||
    modes.find(m => m.name === legacy);
}

export function isShop(path) {
  return /^\/(shop\/?)?$/i.test(path) || Boolean(department(path));
}

export function modeFor(category, service) {
  if (/^food$/i.test(category) || service === "School Tiffin" || /\b(lunch|tiffins?|meals?|restaurants?|kitchen meals)\b/i.test(category)) return "Food";
  if (/^(fresh|fresh fruits?|fresh vegetables?|fresh juices?|juices)$/i.test(category) || service !== "Grocery" || /^(fruits?(&| and | & )vegetables?|fruits?|vegetables?|custom cutting)$/i.test(category)) return "Fresh";
  return "Market";
}

export function partnerStores(rows) {
  const stores = new Map();
  for (const row of rows) {
    if (row.isPartner === true && row.storeId && row.storeName && row.stock > 0 && row.isActive !== false)
      stores.set(row.storeId, row.storeName);
  }
  return stores;
}
