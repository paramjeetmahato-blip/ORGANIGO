const paths={push:"notifications",settlements:"settlements",dashboard:"",orders:"orders",payments:"payments",riders:"riders",about:"about",kitchen:"kitchen"};
const branch={...paths,vendors:"vendors",support:"support",dispatch:"dispatch",tracking:"live-deliveries",inventory:"products",add:"products/new",sales:"sales",accounts:"accounts",packing:"packing"};
const owner={...paths,finance:"finance",master:"catalog",approvals:"catalog/approvals",variants:"catalog/variants",menus:"catalog/menus",stockReport:"catalog/stock",migration:"catalog/review",support:"support",branding:"branding","website-management":"website-management",security:"security",organization:"organizations",cities:"cities","store-admins":"stores",categories:"categories","product-images":"product-images",delivery:"delivery-settings"};
Object.assign(owner,{vendorOverview:"vendors/overview",vendorAdd:"vendors/new",vendorPending:"vendors/pending",vendorDocuments:"vendors/documents",vendorDetails:"vendors/details",vendorRates:"vendors/commission",vendorSuspended:"vendors/suspended",vendorActivity:"vendors/activity",vendors:"vendors",incentives:"rider-incentives",customers:"customers",offers:"offers",subscriptions:"subscriptions",analytics:"analytics",monitoring:"system-health"});
export function adminTab(root,pathname){
  const routes=root==="/super-admin"?owner:root==="/franchise"?{...branch,vendors:"vendors"}:branch;
  return Object.keys(routes).find(tab=>adminPath(root,tab)===pathname.replace(/\/+$/,""));
}
export function adminPath(root,tab){
  const routes=root==="/super-admin"?owner:root==="/franchise"?{...branch,vendors:"vendors"}:branch;
  return Object.hasOwn(routes,tab)&&routes[tab]?root+"/"+routes[tab]:root;
}
export const riderPages=["orders","earnings","help","profile","orders/history","orders/all"];

export function assignedPortals(stores) {
  return [
    ["/store-admin","ORGANIGO Operations","OWN"],
    ["/franchise","Franchise Admin","FRANCHISE"],
    ["/partner","Partner Admin","PARTNER"]
  ].map(([path,label,type])=>({
    path,label,type,stores:stores.filter(store=>(store.branchType ?? "OWN")===type)
  })).filter(portal=>portal.stores.length);
}
