import { Link } from "react-router-dom";
import { useBrand } from "../branding/brand";
import BrandContacts from "../branding/BrandContacts";
import DepartmentPhoto from "../components/DepartmentPhoto";
import { modes } from "../utils/entry.mjs";
import "../styles/customer/Landing.css";

export default function Landing(){
  const brand=useBrand();
  const [first,...rest] = brand.tagline.split(/(?<=\.)\s+/);
  return <div className="welcome-store">
    <header>
      <img src={brand.logo} alt={brand.name} />
      <nav aria-label="Main"><a href="#departments">Departments</a>
        <Link to="/about">Our story</Link><Link to="/about/help">Help</Link>
      </nav>
      <Link className="welcome-login" to="/login">Log in <span aria-hidden="true">&#8599;</span></Link>
    </header>
    <main>
      <section className="welcome-feature">
        <div className="welcome-copy">
          <p className="welcome-kicker">The neighbourhood shop</p>
          <h1>{first}{rest.length > 0 && <em> {rest.join(" ")}</em>}</h1>
          <p>Pick fruit for breakfast, plan lunch or restock the pantry. Set your delivery address to see what&#39;s nearby.</p>
          <Link className="welcome-cta" to="/shop">Start shopping <span aria-hidden="true">&#8594;</span></Link>
        </div>
        <div className="welcome-art">
          <DepartmentPhoto name="Fresh" width={1400} priority />
          <svg className="welcome-leaf" viewBox="0 0 106 82" aria-hidden="true">
            <path d="M49 78Q1 77 2 19Q55 23 49 78" fill="var(--brand-primary)"/>
            <path d="M55 76Q43 19 103 2Q110 64 55 76" fill="var(--brand-secondary)"/>
          </svg>
        </div>
      </section>
      <h2 id="departments">Shop by department</h2>
      <nav className="welcome-choices" aria-label="Browse departments">
        {modes.map(mode=><Link key={mode.name} to={mode.to}>
          <DepartmentPhoto name={mode.name} />
          <div><h3>{mode.name}</h3><p>{mode.description}</p></div>
          <span aria-hidden="true">&#8599;</span>
        </Link>)}
      </nav>
    </main>
    <footer>
      <span>&copy; {new Date().getFullYear()} {brand.name}. {brand.footer}</span>
      <Link to="/about/delivery">Delivery</Link><Link to="/about/privacy">Privacy</Link>
      <Link to="/about/contact">Contact</Link><BrandContacts />
    </footer>
  </div>;
}
