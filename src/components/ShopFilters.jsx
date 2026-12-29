import {useRef,useEffect} from "react";
import {keys, packsOf, unitOf, preparation} from "../utils/shopFilters.mjs";
export default function ShopFilters({rows,params,update,mode,sortControl}){
  const panel=useRef(null);
  useEffect(()=>{
    function open(){panel.current?.showModal()}
    window.addEventListener("organigoFilters",open);
    return ()=>window.removeEventListener("organigoFilters",open);
  },[]);
  const packs=rows.flatMap(packsOf);
  const distinct=fn=>[...new Set(packs.map(fn).filter(Boolean))];
  const active=keys.filter(k=>params.get(k)).length;
  function choice(key,label,values){
    if(!values.length&&!params.has(key))return null;
    return <label>{label}<select value={params.get(key)||""} onChange={e=>update({[key]:e.target.value})}>
      <option value="">All</option>{values.map(([v,name])=><option key={v} value={v}>{name}</option>)}
    </select></label>
  }
  return <dialog className="lm-filter" ref={panel} aria-label="Filter products">
    <header><strong><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M3 6h18M6 12h12M9 18h6"/></svg> Filters {active? "("+active+")":""}</strong><button aria-label="Close" onClick={()=>panel.current.close()}>×</button></header>
    <div>
      {sortControl&&<label>Sort by{sortControl}</label>}
      <label>Max price (INR)<input type="number" min="0" value={params.get("max")||""} onChange={e=>update({max:e.target.value})}/></label>
      {choice("stock","Availability",[["in","In stock"],["out","Sold out"]])}
      {choice("pack","Pack size",distinct(unitOf).map(v=>[v,v]))}
      {mode==="Fresh"&&choice("prep","Preparation",distinct(preparation).map(v=>[v,v]))}
      {mode==="Kitchen"&&choice("diet","Food type",[["VEG","Vegetarian"],["NON_VEG","Non-vegetarian"]])}
      {rows.some(p=>p.productType)&&choice("sale","Buying mode",[["retail","Retail"],["wholesale","Wholesale"]])}
      {choice("offer","Offers",[["yes","Discounted"]])}
      <button onClick={()=>update(Object.fromEntries(keys.map(k=>[k,""])))}>Clear filters</button>
      <button onClick={()=>panel.current.close()}>Show results</button>
    </div>
  </dialog>;
}
