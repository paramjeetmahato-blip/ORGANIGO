import {useState} from "react";
import {Link} from "react-router-dom";
import {department} from "../utils/entry.mjs";
import {canteenItems,mealServices,outlets} from "../utils/marketplaceHome.mjs";
import "../styles/customer/MarketplaceSections.css";

import "../styles/customer/MarketCovers.css";
import "../styles/customer/MealsDaily.css";

function Arrow(){return <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M2 8h12l-5-5m5 5-5 5"/></svg>}
function AddressPrompt(){
  return <div className="og-address"><span>Choose a delivery address to check availability.</span>
    <button onClick={()=>window.dispatchEvent(new Event("organigoChooseDelivery"))}>Select Address <Arrow/></button></div>
}
const types={RESTAURANT:"Restaurants",DHABA:"Dhaba",HOTEL:"Hotels",CAFE:"Cafes",CLOUD_KITCHEN:"Cloud Kitchens"};
const retail={GENERAL:"General store",GROCERY:"Grocery",SUPERMARKET:"Supermarket",DAIRY:"Dairy",BAKERY:"Bakery",FRUIT_VEGETABLE:"Produce"};

export function Discovery({food,directory,products,Photo,query="",shelf}) {
  const [type,setType]=useState("");
  const [all,setAll]=useState(false);
  const stores=outlets(directory,products,food).filter(s=>(!shelf || s.shelf===shelf) && [s.name,s.businessType,...s.items.map(i=>i.category)].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  if(directory.preview)return shelf?<AddressPrompt/>:null;
  if(query && !stores.length)return shelf?<p role="status">No matching sellers here.</p>:null;
  const filtered=stores.filter(s=>!type || s.businessType===type);
  const title=food?"Explore restaurants":"Shop from local stores";
  return <section className="og-discovery" data-food={food}>
    <div className="og-line"><h2>{title}</h2>
      {filtered.length>3 ? <button onClick={()=>setAll(!all)}>{all?"Show less":"View all ("+filtered.length+") →"}</button> :
        <small>{filtered.length} nearby</small>}</div>
    {(food || shelf) && stores.length>0 && <div className="og-filters">{Object.entries({"":"All",...(food?types:Object.fromEntries(Object.entries(retail).filter(([id])=>stores.some(s=>s.businessType===id))))}).map(([key,name])=>
      <button key={key} aria-pressed={type===key} onClick={()=>{setType(key);setAll(false)}}>{name}</button>)}</div>}
    {!filtered.length ? <p>{food?"No matching restaurants available here right now.":"No local stores available here right now."}</p> :
      <div className="og-outlets">{filtered.slice(0,all?undefined:3).map(store=>{
        const photo=store.items.find(i=>i.image)?.image;
        return <Link key={store.storeId} to={department("/",store.shelf).to+"?seller="+encodeURIComponent(store.storeId)}>
          {photo && <Photo src={photo} alt="" preset="thumbnail"/>}
          <span><small>{types[store.businessType] || retail[store.businessType] || "Local partner"}{store.city && " / "+store.city}</small>
          <strong>{store.name}</strong>
          <small>{[...new Set(store.items.map(item=>item.category))].slice(0,3).join(" · ")}</small>
          <b>{food?"View menu":"Shop now"} →</b></span>
        </Link>;
      })}</div>}
  </section>;
}

export default function MarketplaceSections({directory,products,loading,error,retry,renderProduct,brand,Photo,initialMeal,kitchenOnly=false}) {
  const [service,setService]=useState(kitchenOnly?(mealServices.some(([k])=>k===initialMeal)?initialMeal:""):null);
  const [plans,setPlans]=useState("");
  const select=key=>setService(previous=>previous===key?null:key);
  const [mealGroup,setMealGroup]=useState("");
  const menu=canteenItems(directory,products,service);
  const mealGroups=[...new Set(menu.map(p=>p.category))];
  const items=mealGroups.includes(mealGroup)?menu.filter(p=>p.category===mealGroup):menu;
  const busy=loading || !directory;
  const failure=error || directory?.error;
  return <div className="og-market og-editorial">
    <section className="og-meal-discovery" aria-label={brand+" Meals"}>
      <div className="og-meal-heading">
        <div className="og-meal-intro">
      <h2>{brand} Meals</h2>
      <p>Good food for every part of your day.</p>
    </div>
        <button className="og-meal-menu" disabled={busy || !!failure} aria-expanded={service===""} onClick={()=>{setMealGroup("");select("")}}>{service===""?"Hide menu":"Menu"} <Arrow/></button>
      </div>
      <div className="og-meal-links">{mealServices.map(([key,title])=>
        <button key={key} disabled={busy || !!failure} aria-expanded={service===key} onClick={()=>{setMealGroup("");select(key)}}>
          <span className="og-meal-round" data-meal={key}>
  {key === "SCHOOL_TIFFIN" &&
    <img
      src="/categories/school-tiffin.webp"
      width="128"
      height="128"
      loading="lazy"
      alt=""
    />}
</span>
          <span className="og-meal-info">
    <strong>{title}</strong>
    <small>{
      key === "SCHOOL_TIFFIN"
        ? "Made for little learners"
        : key === "OFFICE_LUNCH"
        ? "A better lunch break"
        : "Ghar jaisa khana"
    }</small>
    <span className="og-meal-explore">
      Explore <Arrow/>
    </span>
  </span>
        </button>)}</div>
    </section>
    {service!==null && !busy && !failure && (directory.preview ? <AddressPrompt/> : <section>
      <h3>{mealServices.find(m=>m[0]===service)?.[1] || "Today's menu"}</h3>
      {kitchenOnly && mealGroups.length>1 && <div className="og-filters">
        {["",...mealGroups].map(group=><button key={group} aria-pressed={group===(mealGroups.includes(mealGroup)?mealGroup:"")} onClick={()=>setMealGroup(group)}>{group||"All meals"}</button>)}
      </div>}
      {items.length ? <div className="um-products organigo-product-grid">{items.slice(0,kitchenOnly?undefined:4).map(renderProduct)}</div> :
        <p role="status">No meals available for this selection right now.</p>}
    {!kitchenOnly && items.length>4 && <Link to="/kitchen?view=own">Full kitchen menu &rarr;</Link>}
    </section>)}
    {kitchenOnly && <p>Advance booking unavailable.</p>}
    <section className="og-daily-pass" id="daily-plans" aria-label={brand+" Daily+"}>
      <div className="og-pass-inner">
        <div className="og-pass-brand">
          <strong>DAILY<span>+</span></strong>
          <small>by {brand} · Preview</small>
        </div>
        <div className="og-pass-hero">
          <div>
            <h2>Subscribe. Save.<br/><span>Repeat.</span></h2>
            <p>Your everyday needs, on your schedule.</p>
          </div>

<div className="og-pass-categories">
  <div className="og-daily-category">
    <img src="/categories/dairy.webp"
      alt="" loading="lazy"/>
    <strong>Milk</strong>
  </div>
  <div className="og-daily-category">
    <img src="/categories/vegetables.webp"
      alt="" loading="lazy"/>
    <strong>Vegetables</strong>
  </div>
  <div className="og-daily-category">
    <img src="/categories/fruits.webp"
      alt="" loading="lazy"/>
    <strong>Fruits</strong>
  </div>
  <div className="og-daily-category">
    <span className="og-daily-meal-photo"/>
    <strong>Meals</strong>
  </div>
</div>
        </div>
        <ol className="og-pass-steps" aria-label="Planned subscription process">
          <li><span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 2v6m8-6v6M8 15l3 3 5-5"/></svg></span>Choose plan</li>
          <li><span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg></span>Set schedule</li>
          <li><span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><rect x="3" y="5" width="18" height="15" rx="2"/><path d="M3 10h18M9 15l2 2 4-4"/></svg></span>Get delivery</li>
        </ol>
      </div>
      <button className="og-pass-cta" aria-expanded={plans==="plans"} aria-controls="og-daily-preview" onClick={()=>setPlans(plans==="plans"?"":"plans")}>
        <span>{plans==="plans"?"Hide plan preview":"Explore plans"}</span><Arrow/>
      </button>
      <div id="og-daily-preview" className="og-pass-preview" hidden={!plans} role="status">
        <strong>Enrolment is not open yet.</strong>
        <p>Planned subscriptions include milk, vegetables, fruits, school tiffin, office lunch and meals from ORGANIGO and participating local partners. Plans, schedules and prices will be available when enrolment opens.</p>
      </div>
    </section>
    {!kitchenOnly && <div id="nearby-stores">
      {failure ? <p role="alert">Could not load nearby sellers. <button onClick={retry}>Retry</button></p> :
        busy ? <p role="status">Finding nearby stores…</p> :
        directory.preview ? (service===null && <AddressPrompt/>) : [true,false].map(food=><Discovery key={String(food)} {...{food,directory,products,Photo}}/>)}
    </div>}
  </div>;
}
