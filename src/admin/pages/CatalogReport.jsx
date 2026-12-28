import { useEffect, useState } from "react";
import API_BASE_URL from "../../services/api";
import { getToken } from "../../utils/auth";
import { department } from "../../utils/entry.mjs";
import { shelfFor } from "../../utils/storeCatalog";
import "./CatalogReport.css";

const titles = {
  menus: ["Restaurant Menus", "Kitchen listings by store. Active status does not guarantee local stock."],
  variants: ["Variants & Preparation", "Existing packs, options and preparation times."],
  stockReport: ["Store Inventory", "On-hand quantities by branch and variant, before order availability checks."],
  migration: ["Migration Review", "Legacy master products without a review decision. Read-only preview. No records are changed."]
};

function ReportRow({row, view}) {
  const stock = view === "stockReport" || view === "menus";
  const product = stock ? row.productId : row;
  const branch = stock ? row.branchId : row.catalogBranch;
  const variant = product?.variants?.find(item => item._id === row.variantId);
  const category = row.categoryId?.name || row.category || "";
  const label = department("/",shelfFor(category,row.categoryId?.department))?.label;
  const options = [
    ...(row.variants || []).map(item => item.name),
    ...(row.packTemplates || []).map(item => item.style+" "+item.grams+" g"),
    ...(row.advanced?.preparationOptions || []).map(item => item.name+(item.preparationTimeMinutes ? " ("+item.preparationTimeMinutes+" min)" : ""))
  ].filter(Boolean);
  return <article>
    <div><strong>{product?.name || "Missing product"}</strong>
      <small>{branch?.branchName || (stock ? "Missing store" : "Master catalog")}</small></div>
    <div>{stock ? (row.variantId ? variant?.name || "Missing variant" : "Base stock") : label+" / "+category}
      <small>{stock ? [row.quantityOnHand+" "+row.stockUnit, product?.foodType?.replace("_","-"),
          row.sellingPaise == null ? "No active rate" : "INR "+(row.sellingPaise/100).toFixed(2),
          product?.isActive===false && "Product disabled"].filter(Boolean).join(" · ") :
        view==="migration" ? (!row.categoryId ? "Check category link" : row.categoryId.isActive===false ? "Disabled category" : "Manual review required") :
        [row.foodType?.replace("_","-"), ...options].filter(Boolean).join(" · ")}</small></div>
    <b data-active={row.isActive}>{row.isActive===true?"Active":row.isActive===false?"Disabled":"Unknown"}</b>
  </article>;
}

export default function CatalogReport({view}) {
  const [filter,setFilter]=useState({page:1,q:""});
  const [result,setResult]=useState(null);
  const [title,description]=titles[view];
  const data=result?.filter===filter ? result : null;
  useEffect(()=>{
    const controller=new AbortController();
    async function load(){
      const url=API_BASE_URL+"/api/products/master/report?"+new URLSearchParams({view,...filter});
      const response=await fetch(url,{headers:{Authorization:"Bearer "+getToken()},cache:"no-store",signal:controller.signal});
      if(!response.ok) throw new Error();
      const body=await response.json();
      if(!Array.isArray(body.rows)) throw new Error();
      if(!controller.signal.aborted)setResult({filter,rows:body.rows,more:body.more});
    }
    load().catch(()=>{if(!controller.signal.aborted)setResult({filter,error:true})});
    return ()=>controller.abort();
  },[filter,view]);
  return <section className="catalog-report">
    <h2>{title}</h2><p>{description}</p>
    <form onSubmit={event=>{
      event.preventDefault();
      setFilter({page:1,q:event.currentTarget.elements.search.value.trim()});
    }}>
      <input type="search" name="search" maxLength={80} aria-label="Search listings" placeholder={["stockReport","menus"].includes(view)?"Product or branch name":"Product name"}/>
      <button>Search</button>
    </form>
    {!data ? <p role="status">Loading listings…</p> : data.error ?
      <p role="alert">Could not load listings. <button onClick={()=>setFilter({...filter})}>Retry</button></p> :
      data.rows.length ? data.rows.map(row=><ReportRow key={row._id} row={row} view={view}/>) :
      <p role="status">No matching records.</p>}
    <footer>
      <button disabled={filter.page===1 || !data} onClick={()=>setFilter({...filter,page:filter.page-1})}>Previous</button>
      Page {filter.page}
      <button disabled={!data?.more} onClick={()=>setFilter({...filter,page:filter.page+1})}>Next</button>
    </footer>
  </section>;
}
