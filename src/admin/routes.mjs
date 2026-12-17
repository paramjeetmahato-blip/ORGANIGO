const paths={dashboard:"",orders:"orders",payments:"payments",riders:"riders",about:"about"};
const owner={...paths,"store-admins":"stores",inventory:"products",add:"products/new",categories:"categories",delivery:"delivery-settings"};
export function adminTab(root,pathname){
  const routes=root==="/super-admin"?owner:paths;
  return Object.keys(routes).find(tab=>adminPath(root,tab)===pathname.replace(/\/+$/,""));
}
export function adminPath(root,tab){
  const routes=root==="/super-admin"?owner:paths;
  return Object.hasOwn(routes,tab)&&routes[tab]?root+"/"+routes[tab]:root;
}
export const riderPages=["orders","earnings","help","profile","orders/history","orders/all"];
