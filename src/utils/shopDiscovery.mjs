import {serviceFor} from "./storeCatalog.js";
import {outlets} from "./marketplaceHome.mjs";

function priorities(csv){
  const keys=csv.split(",").map(k=>k.trim().toLowerCase()).filter(Boolean);
  return value=>{
    const i=keys.indexOf(String(value).toLowerCase());
    return i<0?Infinity:i;
  };
}
export function picks(products,row){
  const rank=priorities(row.products);
  return products.filter(p=>p.shelf===row.id && p.isActive!==false).sort((a,b)=>
    rank(a.id)-rank(b.id)||Number(!!b.isOnOffer)-Number(!!a.isOnOffer));
}
export function shortcuts(products,row){
  const rank=priorities(row.categories);
  const patterns=row.id==="Fresh"?[/vegetable/i,/fruit/i,/cut|peeled/i,/combo/i]:
    [/dairy|milk/i,/staple|grain|rice|atta/i,/snack|beverage/i,/household|cleaning/i];
  const names=new Map();
  for(const p of products){
    const name=p.aisle||p.category;
    if(!name||names.has(name))continue;
    const query=new URLSearchParams({category:p.category,service:serviceFor(p.category)});
    if(name!==p.category)query.set("subcategory","group-"+name);
    names.set(name,{name,query,image:p.shelfPhoto&&name===p.category?p.shelfPhoto:p.image});
  }
  const sorted=[...names.values()].sort((a,b)=>rank(a.name)-rank(b.name));
  const featured=sorted.filter(c=>Number.isFinite(rank(c.name)));
  for(const pattern of patterns){
    const match=sorted.find(c=>pattern.test(c.name)&&!featured.includes(c));
    if(match)featured.push(match);
  }
  return [...new Set([...featured,...sorted])].slice(0,4);
}
export function storesFor(directory,products){
  const seen=new Set();
  return [true,false].flatMap(food=>outlets(directory,products,food)).filter(store=>{
    if(seen.has(store.storeId))return false;
    seen.add(store.storeId);
    return true;
  }).map(store=>({...store,group:store.shelf==="Kitchen"?"Restaurants":
    /^(GENERAL|GROCERY|SUPERMARKET)$/.test(store.businessType)?"Grocery Stores":"Other Retail",
    photo:store.photo||store.image||store.items.find(item=>item.image)?.image}));
}
