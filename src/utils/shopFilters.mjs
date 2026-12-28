export const keys=["prep","pack","sale","diet","max","offer","stock"];
export const packsOf=p=>p.packs?.length?p.packs:[p];
export const unitOf=p=>String(p.unit||p.quantity||"").split("/").at(-1).trim();
export function preparation(p){
  const label=p.unit||p.quantity||"";
  if(/peeled/i.test(label)) return "Peeled";
  if(/cut|chopped|diced|grated|sliced|shredded/i.test(label)) return "Cut";
  return /whole/i.test(label)?"Whole":"";
}
export function matchesShop(p,f){
  if(f.diet && p.foodType!==f.diet)return false;
  if(f.sale && p.productType!==f.sale && p.productType!=="both")return false;
  if(f.stock && (f.stock==="in")!==(p.stock>0))return false;
  if(!f.prep && !f.pack && !f.offer && !f.max)return true;
  return packsOf(p).some(v=>
    (v.stock==null || (f.stock==="out" ? v.stock===0 : v.stock>0)) &&
    (!f.pack || unitOf(v)===f.pack) &&
    (!f.prep || preparation(v)===f.prep) &&
    (!f.max || (v.price!=null && Number(v.price)<=Number(f.max))) &&
    (!f.offer || Number(v.originalPrice||v.oldPrice)>Number(v.price))
  );
}
