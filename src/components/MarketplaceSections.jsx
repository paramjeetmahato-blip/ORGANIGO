import {useState} from "react";
import {Link} from "react-router-dom";
import {department} from "../utils/entry.mjs";
import {canteenItems,mealServices,outlets} from "../utils/marketplaceHome.mjs";
import "../styles/customer/MarketplaceSections.css";

const types={RESTAURANT:"Restaurants",DHABA:"Dhaba",HOTEL:"Hotels",CAFE:"Cafes",CLOUD_KITCHEN:"Cloud Kitchens"};
const retail={GENERAL:"General store",GROCERY:"Grocery",SUPERMARKET:"Supermarket",DAIRY:"Dairy",BAKERY:"Bakery",FRUIT_VEGETABLE:"Produce"};

function Discovery({food,directory,products,Photo}) {
  const [type,setType]=useState("");
  const [all,setAll]=useState(false);
  const stores=outlets(directory,products,food);
  const filtered=stores.filter(s=>!type || s.businessType===type);
  const title=food?"Explore restaurants":"Shop from local stores";
  return <section className="og-discovery" data-food={food}>
    <div className="og-line"><h2>{title}</h2>
      {filtered.length>3 ? <button onClick={()=>setAll(!all)}>{all?"Show less":"View all ("+filtered.length+") →"}</button> :
        <small>{filtered.length} nearby</small>}</div>
    {food && stores.length>0 && <div className="og-filters">{Object.entries({"":"All",...types}).map(([key,name])=>
      <button key={key} aria-pressed={type===key} onClick={()=>{setType(key);setAll(false)}}>{name}</button>)}</div>}
    {!filtered.length ? <p>{directory.preview?"Choose a serviceable address to see nearby options.":food?"No matching restaurants available here right now.":"No local stores available here right now."}</p> :
      <div className="og-outlets">{filtered.slice(0,all?undefined:3).map(store=>{
        const photo=store.items.find(i=>i.image)?.image;
        return <Link key={store.storeId} to={department("/",store.shelf).to+"?seller="+encodeURIComponent(store.storeId)}>
          {photo && <Photo src={photo} alt="" preset="thumbnail"/>}
          <span><small>{types[store.businessType] || retail[store.businessType] || "Local partner"} · {store.city}</small>
          <strong>{store.name}</strong>
          <small>{[...new Set(store.items.map(item=>item.category))].slice(0,3).join(" · ")}</small>
          <b>{food?"View menu":"Shop now"} →</b></span>
        </Link>;
      })}</div>}
  </section>;
}

export default function MarketplaceSections({directory,products,loading,error,retry,renderProduct,brand,Photo}) {
  const [service,setService]=useState(null);
  const [plans,setPlans]=useState(false);
  const select=key=>setService(previous=>previous===key?null:key);
  const items=canteenItems(directory,products,service);
  const busy=loading || !directory;
  const failure=error || directory?.error;
  return <div className="og-market">
    <section className="og-canteen">
      <div className="og-line"><div><small>OUR OWN KITCHEN</small><h2>{brand} Canteen</h2></div>
        <button aria-expanded={service===""} onClick={()=>select("")}>View today's menu →</button></div>
      <p>Ghar jaisa khana, har din.</p>
      <div className="og-meals">{mealServices.map(([key,title,photo])=>
        <button key={key} aria-expanded={service===key} onClick={()=>select(key)}>
          <img src={"/categories/"+photo} loading="lazy" alt=""/><strong>{title}</strong>
        </button>)}</div>
    </section>
    {service!==null && !busy && !failure && <section>
      <h3>{mealServices.find(m=>m[0]===service)?.[1] || "Today's menu"}</h3>
      {items.length ? <div className="um-products organigo-product-grid">{items.map(renderProduct)}</div> :
        <p role="status">{directory.preview?"Select your delivery address to check this menu.":"No meals available for this selection right now."}</p>}
    </section>}
    <section className="og-daily" id="daily-plans">
      <div className="og-line"><div><small>{brand.toUpperCase()} DAILY</small><h2>Subscribe &amp; Save</h2></div>
        <button aria-expanded={plans} onClick={()=>setPlans(!plans)}>{plans?"Hide plans":"Explore plans →"}</button></div>
      <p>School tiffin, office lunch, fresh fruits and daily meals.</p>
      {plans && <div className="og-preview"><strong>Plan preview · Enrolment is not open yet</strong>
        <p>School tiffin · Office lunch · Home meals · Milk &amp; dairy · Fresh produce · Monthly groceries</p></div>}
    </section>
    <div id="nearby-stores">
      {failure ? <p role="alert">Could not load nearby sellers. <button onClick={retry}>Retry</button></p> :
        busy ? <p role="status">Finding nearby stores…</p> :
        [true,false].map(food=><Discovery key={String(food)} {...{food,directory,products,Photo}}/>)}
    </div>
  </div>;
}
