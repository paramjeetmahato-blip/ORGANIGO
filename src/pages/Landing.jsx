import Grow from "../components/Grow";
import {mealServices} from "../utils/marketplaceHome.mjs";
import "../styles/customer/LocalMarket.css";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useBrand } from "../branding/brand";
import Footer from "../components/Footer";
import DepartmentPhoto from "../components/DepartmentPhoto";
import { modes } from "../utils/entry.mjs";
import { fetchPublicProducts } from "../services/productApi";
import { readLocation } from "../utils/customerLocation";
import { coverage } from "../utils/deliveryZones";
import "../styles/customer/Landing.css";

function deliveryText() {
  try {
    const hub = JSON.parse(localStorage.getItem("organigoDeliverySettings"));
    const point = readLocation();
    if (hub?.active === false) return "Delivery is paused.";
    if (point?.approximate)
      return "Choose your exact delivery address to confirm availability.";
    if (hub && Number.isFinite(point?.latitude) && Number.isFinite(point?.longitude)) {
      return coverage(hub,point.latitude,point.longitude).available
        ? "Your selected address is within our delivery area."
        : "We don’t deliver here yet. Browse products or select a delivery address in Chaibasa to order.";
    }
    if (hub?.active && Number(hub.radius)>0) return `Our main store delivers within ${hub.radius} km. Check your address for nearby stores.`;
  } catch { /* Address selection stays available without storage. */ }
  return "Choose your address to check which stores deliver to you.";
}

export default function Landing(){
  const brand=useBrand();
  const [area,setArea]=useState("Choose your address to check which stores deliver to you.");
  const [stock,setStock]=useState(null);
  useEffect(()=>{
    let mounted=true;
    const refresh=()=>setArea(deliveryText());
    refresh();
    window.addEventListener("organigoLocationUpdated",refresh);
    window.addEventListener("organigoSelectedAddressUpdated",refresh);
    window.addEventListener("organigoDeliverySettingsUpdated",refresh);
    fetchPublicProducts().then(rows=>{
      if(mounted) setStock(rows.filter(p=>p.isActive!==false && p.stock>0));
    }).catch(()=>{ /* Leave availability unconfirmed. */ });
    return ()=>{mounted=false;window.removeEventListener("organigoLocationUpdated",refresh);
      window.removeEventListener("organigoSelectedAddressUpdated",refresh);window.removeEventListener("organigoDeliverySettingsUpdated",refresh);};
  },[]);
  const status=pattern=>stock===null ? "Check availability" :
    stock.some(p=>pattern.test(p.category)) ? "View selection" : "Currently unavailable";
  return <><div className="welcome-store lm-landing">
    <header>
      <img src={brand.logo} alt={brand.name} />
      <nav aria-label="Main"><a href="#departments">Our Services</a>
        <Link to="/about">About Us</Link><Link to="/about/help">Help &amp; Support</Link>
      </nav>
      <Link to="/login">Login</Link>
      <Link className="welcome-cta" to="/shop">Start Shopping &rarr;</Link>
    </header>
    <main>
      <section className="welcome-feature">
        <div>
          <small>{brand.tagline}</small>
          <h1>Freshness.<br/>Convenience.<br/><em>Opportunity<span>.</span></em></h1>
          <p>Your local marketplace for fresh groceries, delicious meals and everyday essentials.</p>
          <Link className="welcome-cta" to="/shop">Start Shopping &rarr;</Link>
          <Link to="/about/partner">Partner with us &rarr;</Link>
        </div>
        <Link to="/shop" aria-label="Browse all departments" className="welcome-art">
          <DepartmentPhoto collection="landing" name="Fresh" width={1100} priority />
        </Link>
      </section>
      <h2 id="departments">One platform, three experiences</h2>
      <nav className="welcome-choices" aria-label="Browse departments">
        {modes.map(mode=><Link key={mode.name} to={mode.to}>
          <div><h3>{mode.label} &rarr;</h3><p>{mode.subtitle}</p></div>
          <DepartmentPhoto collection="cards" name={mode.name} width={320} />
        </Link>)}
      </nav>
      <h2>ORGANIGO Canteen</h2>
      <nav className="lm-meal-links" aria-label="Canteen meals">{mealServices.map(([id,label,photo])=><Link key={id} to={"/kitchen?view=own&meal="+id}><img src={"/categories/"+photo} loading="lazy" alt=""/>{label} →</Link>)}</nav>
      <section className="lm-plan"><div><small>ORGANIGO DAILY · PREVIEW</small><h2>Meals &amp; fruit boxes</h2><Link to="/shop#daily-plans">Explore plans →</Link></div><img loading="lazy" src="/categories/daily-market.webp" alt=""/></section>
      <Grow landing/>
      <h2>Our commitment</h2>
      <div className="lm-trust">{["Freshness","Hygiene","Local businesses","Convenient delivery"].map((label,i)=><span key={label}><svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d={["M4 20 16 8M6 18C-1 6 14 5 21 3 20 14 18 21 6 18Z","M12 2Q5 11 5 15a7 7 0 0 0 14 0Q19 11 12 2ZM9 15l2 2 4-5","M3 10h18l-3-7H6zM5 10v11h14V10M9 21v-6h6v6","M2 17V5h12v12H8m6-9h5l3 5v4h-2M8 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0m12 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0"][i]}/></svg>{label}</span>)}</div>
      <details className="lm-guide"><summary>Delivery &amp; services</summary><p>{area}</p><Link to="/fresh">Salads &amp; juices · {status(/salad|juice/i)}</Link> · <Link to="/fresh">Custom cutting · {status(/custom cutting/i)}</Link></details>
      <nav className="lm-final"><Link className="welcome-cta" to="/shop">Start shopping →</Link><Link to="/about/partner">Become a partner</Link><Link to="/about/careers">Work with us</Link></nav>
    </main>
  </div><Footer landing /></>;
}
