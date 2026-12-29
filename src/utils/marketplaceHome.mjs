import { shelfFor } from "./storeCatalog.js";

export const mealServices = [
  ["SCHOOL_TIFFIN","School Tiffin","card-tiffin-preview.jpg"],
  ["OFFICE_LUNCH","Office Lunch","meals-preview.jpg"],
  ["MEALS","Home Meals","window-kitchen.webp"]
];

export function canteenItems(directory, products, service) {
  if (!directory || directory.preview || directory.error) return [];
  const kitchens = new Map((directory.kitchens || []).map(k=>[k.storeId,k.services]));
  return products.filter(p=>{
    const allowed=kitchens.get(p.storeId);
    if (!allowed || p.isPartner || p.shelf!=="Kitchen" || !(p.stock>0) || p.isActive===false) return false;
    const category=p.category || "";
    const kind=/tiffin|school/i.test(category) ? "SCHOOL_TIFFIN" :
      /office|corporate/i.test(category) ? "OFFICE_LUNCH" :
      /breakfast/i.test(category) ? "BREAKFAST" : /meal|lunch|dinner|thali/i.test(category) ? "MEALS" : null;
    return !!kind && allowed.includes(kind) && (!service || kind===service);
  });
}

export function outlets(directory, products, food) {
  if (!directory || directory.preview || directory.error) return [];
  return directory.stores.flatMap(store=>{
    if (!store.isPartner || !/^STR-[A-F0-9]{24}$/.test(store.storeId)) return [];
    const listings=store.listings ?? products.filter(p=>p.isPartner && p.storeId===store.storeId && p.stock>0);
    const items=listings.filter(p=>((p.shelf || shelfFor(p.category || "",p.department))==="Kitchen")===food);
    if(!items.length)return [];
    const shelf=items.some(p=>(p.shelf || shelfFor(p.category || "",p.department))==="Mart")?"Mart":food?"Kitchen":"Fresh";
    return [{...store,items,shelf}];
  });
}
