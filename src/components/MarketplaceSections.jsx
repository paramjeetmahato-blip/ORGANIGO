import {useState} from "react";
import {Link} from "react-router-dom";
import {department} from "../utils/entry.mjs";
import {canteenItems,mealServices,outlets} from "../utils/marketplaceHome.mjs";
import "../styles/customer/MarketplaceSections.css";

import "../styles/customer/MarketCovers.css";

function Arrow(){return <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M2 8h12l-5-5m5 5-5 5"/></svg>}
function AddressPrompt(){
  return <div className="og-address"><span>Choose a delivery address to check availability.</span>
    <button onClick={()=>window.dispatchEvent(new Event("organigoChooseDelivery"))}>Select Address <Arrow/></button></div>
}
const serviceCopy={
  SCHOOL_TIFFIN:["Healthy lunch for your child.","Explore tiffin"],
  OFFICE_LUNCH:["Fresh meals for your workday.","Explore meals"],
  MEALS:["Ghar jaisa lunch & dinner.","View meals"]
};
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

export default function MarketplaceSections({directory,products,loading,error,retry,renderProduct,brand,Photo,kitchenOnly=false}) {
  const [service,setService]=useState(kitchenOnly?"":null);
  const [plans,setPlans]=useState("");
  const select=key=>setService(previous=>previous===key?null:key);
  const [mealGroup,setMealGroup]=useState("");
  const menu=canteenItems(directory,products,service);
  const mealGroups=[...new Set(menu.map(p=>p.category))];
  const items=mealGroups.includes(mealGroup)?menu.filter(p=>p.category===mealGroup):menu;
  const busy=loading || !directory;
  const failure=error || directory?.error;
  return <div className="og-market og-editorial">
    <section className="og-canteen">
      <div className="og-line"><div><small>OUR OWN KITCHEN</small><h2>{brand} Canteen</h2></div>
        <button disabled={busy || !!failure} aria-expanded={service===""} onClick={()=>{setMealGroup("");select("")}}>{service===""?"Hide menu":"View today's menu"} <Arrow/></button></div>
      <p>Ghar jaisa khana, har din.</p>
      <div className="og-meals">{mealServices.map(([key,title,photo])=>
        <button key={key} disabled={busy || !!failure} aria-expanded={service===key} onClick={()=>{setMealGroup("");select(key)}}>
          {photo==="meals.jpg"?<span className="lunch-photo" aria-hidden="true"/>:<img src={"/categories/"+photo} loading="lazy" alt=""/>}<span className="og-meal-copy"><strong>{title}</strong><span>{serviceCopy[key][0]}</span><b>{serviceCopy[key][1]} <Arrow/></b></span>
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
    {kitchenOnly && <p>Scheduled menus, advance orders and delivery slots are unavailable.</p>}
    <section className="og-daily" id="daily-plans">
      <div className="daily-copy">
        <small>{brand.toUpperCase()} DAILY &middot; PREVIEW</small>
        <h2>Subscribe &amp; Save</h2>
        <strong>Your daily meals &amp; essentials, delivered on schedule.</strong>
        <p>Preview daily, weekly and monthly options for tiffin, office lunch, home meals and fresh produce.</p>
        <div className="daily-actions">
          <button aria-expanded={plans==="plans"} onClick={()=>setPlans(plans==="plans"?"":"plans")}>Explore Plans <Arrow/></button>
          <button aria-expanded={plans==="help"} onClick={()=>setPlans(plans==="help"?"":"help")}>How it works</button>
        </div>
      </div>
      <div className="daily-art"><img src="/categories/daily-market.webp" width="1260" height="420" loading="lazy" alt="Lunchbox, fruit and vegetables"/>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 2v6m8-6v6M8 15l3 3 5-5"/></svg></div>
      {plans && <div className="og-preview" role="status"><strong>Plan preview &middot; Enrolment is not open yet</strong>
        {plans==="help"?<ol><li>Choose a meal or grocery plan.</li><li>Select delivery days and an available time slot.</li><li>Review and confirm the subscription.</li><li>Receive deliveries on your schedule.</li></ol>:
        <p>Meals &middot; School tiffin, office lunch and home meals<br/>Essentials &middot; Fruit and vegetable deliveries</p>}</div>}
    </section>
    {!kitchenOnly && <div id="nearby-stores">
      {failure ? <p role="alert">Could not load nearby sellers. <button onClick={retry}>Retry</button></p> :
        busy ? <p role="status">Finding nearby stores…</p> :
        directory.preview ? (service===null && <AddressPrompt/>) : [true,false].map(food=><Discovery key={String(food)} {...{food,directory,products,Photo}}/>)}
    </div>}
  </div>;
}
