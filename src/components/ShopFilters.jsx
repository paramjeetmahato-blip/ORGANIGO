import {keys, packsOf, unitOf, preparation} from "../utils/shopFilters.mjs";
export default function ShopFilters({rows,params,update,mode}){
  const packs=rows.flatMap(packsOf);
  const distinct=fn=>[...new Set(packs.map(fn).filter(Boolean))];
  const active=keys.filter(k=>params.get(k)).length;
  function choice(key,label,values){
    if(!values.length&&!params.has(key))return null;
    return <label>{label}<select value={params.get(key)||""} onChange={e=>update({[key]:e.target.value})}>
      <option value="">All</option>{values.map(([v,name])=><option key={v} value={v}>{name}</option>)}
    </select></label>
  }
  return <details className="shop-refine">
    <summary><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M3 6h18M6 12h12M9 18h6"/></svg> Filters {active? "("+active+")":""}</summary>
    <div>
      <label>Max price (INR)<input type="number" min="0" value={params.get("max")||""} onChange={e=>update({max:e.target.value})}/></label>
      {choice("stock","Availability",[["in","In stock"],["out","Sold out"]])}
      {choice("pack","Pack size",distinct(unitOf).map(v=>[v,v]))}
      {mode==="Fresh"&&choice("prep","Preparation",distinct(preparation).map(v=>[v,v]))}
      {mode==="Kitchen"&&choice("diet","Food type",[["VEG","Vegetarian"],["NON_VEG","Non-vegetarian"]])}
      {rows.some(p=>p.productType)&&choice("sale","Buying mode",[["retail","Retail"],["wholesale","Wholesale"]])}
      {choice("offer","Offers",[["yes","Discounted"]])}
      <button onClick={()=>update(Object.fromEntries(keys.map(k=>[k,""])))}>Clear filters</button>
    </div>
  </details>;
}
