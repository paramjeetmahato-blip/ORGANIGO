import { Link } from "react-router-dom";
import { useBrand } from "../branding/brand";
import BrandContacts from "../branding/BrandContacts";
import { modes } from "../utils/entry.mjs";
import "../styles/customer/Landing.css";

export default function Landing(){
  const brand=useBrand();
  return <div className="welcome-store">
    <header>
      <img src={brand.logo} alt={brand.name} />
      <nav aria-label="Shopping modes">{modes.map(mode=><Link key={mode.name} to={mode.to}>{mode.name}</Link>)}</nav>
      <Link to="/about">About us</Link>
      <Link className="welcome-login" to="/login">Log in</Link>
    </header>
    <main>
      <section className="welcome-feature">
        <div>
          <p className="welcome-kicker">{brand.name}</p>
          <h1>{brand.tagline}</h1>
          <p>From the fruit bowl to the kitchen shelf. Choose your delivery address to see what's available nearby.</p>
          <Link className="welcome-cta" to="/?shop=1">Start shopping <span aria-hidden="true">&#8594;</span></Link>
        </div>
        <img src="https://images.unsplash.com/photo-1610832958506-aa56368176cf?auto=format&fit=crop&w=1400&q=85"
          alt="An assortment of fresh fruit" fetchPriority="high" referrerPolicy="no-referrer"
          onError={event=>{event.currentTarget.hidden=true;}} />
      </section>
      <nav className="welcome-choices" aria-label="Browse departments">
        {modes.map((mode,i)=><Link key={mode.name} to={mode.to}>
          <span className="welcome-number">0{i+1}</span>
          <div><h2>{mode.name}</h2><p>{mode.description}</p></div>
          <span aria-hidden="true">&#8599;</span>
        </Link>)}
      </nav>
    </main>
    <footer>
      <span>&copy; {new Date().getFullYear()} {brand.name}. {brand.footer}</span>
      <Link to="/about/delivery">Delivery</Link>
      <Link to="/about/privacy">Privacy</Link>
      <Link to="/about/contact">Contact</Link>
      <BrandContacts />
    </footer>
  </div>;
}
