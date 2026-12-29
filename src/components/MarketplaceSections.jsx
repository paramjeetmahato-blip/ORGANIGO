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

// Existing category photographs; preview imagery does not represent live stock.
const categoryPhotos = {
  school: ["/categories/school-tiffin.webp",372,249,"School lunchboxes with sandwiches, fruit and snacks"],
  tiffin: ["/categories/card-tiffin-preview.jpg",420,140,"Roti, vegetables and fruit in a divided lunchbox"],
  kitchen: ["/categories/window-kitchen.webp",960,320,"Indian dishes, thali and breads"],
  dairy: ["/categories/dairy.webp",371,247,"Milk bottle, milk glass, curd and dairy products"],
  fruit: ["/categories/fruits.webp",374,247,"Whole mangoes, apples, grapes and papaya"],
  vegetables: ["/categories/vegetables.webp",372,247,"Fresh tomatoes, greens, cauliflower and vegetables"],
  cut: ["/categories/fresh-cut.webp",372,249,"Cut fruits and prepared vegetables in clear containers"],
  juice: ["/categories/salads-juices.webp",371,249,"Salad, fruit bowl and juices"],
  dishes: ["/categories/meals.jpg",1254,1254,""]
};
const mealArt = {
  SCHOOL_TIFFIN: [["school"],["tiffin"],["dishes",3,3,"Idli with chutney"]],
  OFFICE_LUNCH: [["tiffin"],["dishes",4,3,"Indian lunchbox"],["dishes",3,4,"Indian thali"]],
  MEALS: [["kitchen"],["dishes",3,4,"Indian thali"],["dishes",3,3,"Idli and chutney"]]
};
const dailyCategories = [
  {key:"dairy",title:"Milk & Dairy",art:[["dairy"]],preview:"Milk and dairy subscription options."},
  {key:"produce",title:"Fruits & Vegetables",art:[["fruit"],["vegetables"],["cut"],["juice"]],preview:"Whole and prepared fruit and vegetable subscriptions."},
  {key:"meals",title:"Meals",art:[["kitchen"],["dishes",4,3,"Packed lunchbox"],["dishes",3,4,"Indian thali"]],preview:"School tiffin, office lunch and home meal subscriptions."}
];
function FoodCollage({art}) {
  return <span className="og-food-collage" data-count={art.length}>
    {art.map(([key,col,row,description],index)=>{
      const [src,width,height,alt]=categoryPhotos[key];
      return <span key={index} className={"og-food-layer"+(col?" og-food-sprite":"")}
        style={col?{"--sprite-x":(1-col)*20+"%","--sprite-y":(1-row)*20+"%"}:undefined}>
        <img src={src} width={width} height={height} alt={description || alt} loading="lazy" decoding="async"/>
      </span>;
    })}
  </span>;
}

export default function MarketplaceSections({directory,products,loading,error,retry,renderProduct,brand,Photo,initialMeal,kitchenOnly=false}) {
  const [service,setService]=useState(kitchenOnly?(mealServices.some(([k])=>k===initialMeal)?initialMeal:""):null);
  const [plans,setPlans]=useState("");
  const togglePlan=key=>setPlans(previous=>previous===key?"":key);
  const activePlan=dailyCategories.find(category=>category.key===plans);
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
        <h2>{brand} Meals</h2>
        <button className="og-meal-menu" disabled={busy || !!failure} aria-expanded={service===""} onClick={()=>{setMealGroup("");select("")}}>{service===""?"Hide menu":"Menu"} <Arrow/></button>
      </div>
      <div className="og-meal-links" aria-busy={busy}>{mealServices.map(([key,title])=>
        <button className="og-food-card" data-meal={key} key={key} disabled={busy || !!failure} aria-label={title} aria-expanded={service===key} onClick={()=>{setMealGroup("");select(key)}}>
          <span className="og-food-title"><strong>{title}</strong><Arrow/></span>
          <FoodCollage art={mealArt[key]}/>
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
          <div className="og-pass-lockup"><strong>DAILY<span>+</span></strong><small>by {brand}</small></div>
          <h2>Subscribe &amp; Save</h2>
          <p>Subscription preview</p>
        </div>
        <div className="og-pass-categories">
          {dailyCategories.map(({key,title,art})=>
            <button key={key} className="og-food-card" data-daily={key} aria-label={title+" subscription preview"} aria-expanded={plans===key} aria-controls="og-daily-preview" onClick={()=>togglePlan(key)}>
              <span className="og-food-title"><strong>{title}</strong><Arrow/></span>
              <FoodCollage art={art}/>
            </button>)}
        </div>
        <button className="og-pass-cta" aria-expanded={!!plans} aria-controls="og-daily-preview" onClick={()=>plans?setPlans(""):togglePlan("plans")}>
          <span>{plans?"Close plan preview":"Explore subscription plans"}</span><Arrow/>
        </button>
      </div>
      <div id="og-daily-preview" className="og-pass-preview" hidden={!plans} role="status">
        <strong>{activePlan?activePlan.title:"Subscription plans"} — enrolment is not open yet.</strong>
        <p>{activePlan?activePlan.preview:"Planned milk, produce and meal subscriptions from ORGANIGO and participating local partners."} Availability, schedules and prices will be confirmed when enrolment opens.</p>
      </div>
    </section>
    {!kitchenOnly && <div id="nearby-stores">
      {failure ? <p role="alert">Could not load nearby sellers. <button onClick={retry}>Retry</button></p> :
        busy ? <p role="status">Finding nearby stores…</p> :
        directory.preview ? (service===null && <AddressPrompt/>) : [true,false].map(food=><Discovery key={String(food)} {...{food,directory,products,Photo}}/>)}
    </div>}
  </div>;
}
