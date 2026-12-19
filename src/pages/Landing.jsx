import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useBrand } from "../branding/brand";
import BrandContacts from "../branding/BrandContacts";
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
    if (hub && Number.isFinite(point?.latitude) && Number.isFinite(point?.longitude)) {
      return coverage(hub,point.latitude,point.longitude).available
        ? "Your selected address is within our delivery area."
        : "Your selected address is outside our delivery area.";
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
    window.addEventListener("organigoDeliverySettingsUpdated",refresh);
    fetchPublicProducts().then(rows=>{
      if(mounted) setStock(rows.filter(p=>p.isActive!==false && p.stock>0));
    }).catch(()=>{ /* Leave availability unconfirmed. */ });
    return ()=>{mounted=false;window.removeEventListener("organigoDeliverySettingsUpdated",refresh);};
  },[]);
  const status=pattern=>stock===null ? "Check availability" :
    stock.some(p=>pattern.test(p.category)) ? "View selection" : "Currently unavailable";
  return <div className="welcome-store">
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
          <h1>Freshness for<br/><em>every day<span>.</span></em></h1>
          <p>From crisp vegetables for your sabzi to a ready lunch or a pantry refill, explore what’s in your neighbourhood.</p>
          <Link className="welcome-cta" to="/shop">Start Shopping &rarr;</Link>
          <a href="#departments">Explore Services &darr;</a>
        </div>
        <div className="welcome-art">
          <DepartmentPhoto collection="landing" name="Fresh" width={1100} priority />
          <DepartmentPhoto collection="landing" name="Food" width={600} priority />
          <DepartmentPhoto collection="landing" name="Market" width={600} priority />
        </div>
      </section>
      <h2 id="departments">Our services</h2>
      <nav className="welcome-choices" aria-label="Browse departments">
        {modes.map((mode,i)=><Link key={mode.name} to={mode.to}>
          <div><h3>{mode.name} &rarr;</h3><p>{[
            "Fruit, vegetables, custom cuts, salads and juices",
            "Lunch and tiffin from our kitchen and partner restaurants",
            "Groceries and daily essentials from our stores and partners"
          ][i]}</p></div>
          <DepartmentPhoto collection="cards" name={mode.name} width={320} />
        </Link>)}
      </nav>
      <p>Selection depends on your address and current stock.</p>
      <section className="welcome-info">
        <div><h2>How it works</h2><p>Choose your address, compare nearby options and review delivery charges at checkout.</p></div>
        <div><h2>Salads &amp; juices</h2><p>Find prepared bowls and drinks by pack size.</p><Link to="/fresh">{status(/salad|juice/i)} &rarr;</Link></div>
        <div><h2>Custom cutting</h2><p>Check each pack for the cut, portion and weight before adding it.</p>
          <Link to="/fresh">{status(/custom cutting/i)} &rarr;</Link></div>
        <div><h2>Lunch &amp; tiffin</h2><p>Browse meal options for a school day or a working lunch.</p>
          <Link to="/food">{status(/lunch|tiffin/i)} &rarr;</Link></div>
        <div><h2>Why {brand.name}?</h2><p>Compare pack sizes and prices, save your addresses and track orders in one place.</p></div>
        <div><h2>Delivery coverage</h2><p>{area}</p><Link to="/shop">Check my area &rarr;</Link></div>
        <div><h2>Customer support</h2><Link to="/about/help">Get help with an order &rarr;</Link><BrandContacts /></div>
      </section>
    </main>
    <footer><span>&copy; {new Date().getFullYear()} {brand.name}. {brand.footer}</span>
      <Link to="/about/delivery">Delivery</Link><Link to="/about/privacy">Privacy</Link>
      <Link to="/about/contact">Contact</Link></footer>
  </div>;
}
