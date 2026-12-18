export function showLanding(location, desktop, authenticated) {
  return desktop && !authenticated && location.pathname === "/" &&
    !location.search && !location.hash && !location.state && location.key === "default";
}

export const modes = [
  {name:"Fresh",to:"/?mode=Fresh",description:"Fruit, vegetables, salads and juices"},
  {name:"Food",to:"/?mode=Food",description:"Tiffin and prepared meals"},
  {name:"Market",to:"/?mode=Market",description:"Groceries and household essentials"}
];

export function modeFor(category, service) {
  if (service === "School Tiffin" || /\b(lunch|tiffins?|meals?|restaurant|kitchen meals)\b/i.test(category)) return "Food";
  if (service !== "Grocery" || /^(fruits?(&| and | & )vegetables?|fruits?|vegetables?|custom cutting)$/i.test(category)) return "Fresh";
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
