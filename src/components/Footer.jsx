import BrandContacts from "../branding/BrandContacts";
import {useBrand} from "../branding/brand";
import { Link } from "react-router-dom";
import "../styles/customer/Footer.css";

/* =========================================
   ORGANIGO FOOTER LINKS
========================================= */

const usefulLinks = [
  { name: "About Us", path: "/about" },
  { name: "Contact Us", path: "/about/contact" },
  { name: "Careers", path: "/about/careers" },
  { name: "Partner With Us", path: "/about/partner" },
  { name: "Help Center", path: "/about/help" },
  { name: "FAQs", path: "/about/faqs" },
  { name: "Order Support", path: "/about/order-support" },
  { name: "Delivery Information", path: "/about/delivery" },
  { name: "Privacy Policy", path: "/about/privacy" },
  { name: "Terms & Conditions", path: "/about/terms" },
  { name: "Refund & Cancellation", path: "/about/refund" },
  { name: "Licenses & Registrations", path: "/about/licenses" },
  { name: "Open Source Libraries", path: "/about/open-source" },
];

const categories = [
  { name: "Fresh Fruits", value: "Fruits" },
  { name: "Fresh Vegetables", value: "Vegetables" },
  { name: "Milk & Dairy Products", value: "Dairy" },
  { name: "Fresh Juice", value: "Juice" },
  { name: "Bakery & Bread", value: "Bakery" },
  { name: "Snacks", value: "Snacks" },
  { name: "Beverages", value: "Beverages" },
  { name: "Grocery & Essentials", value: "Grocery" },
];

const groups = [
  ["Company", [0,2,3,11]],
  ["Customer support", [4,1,5,6]],
  ["Policies", [7,10,9,8,12]]
];
function topOfPage() {
  window.scrollTo({top:0,behavior:"smooth"});
}

export default function Footer({landing=false}) {
  const brand=useBrand();
  const sections=[
    ["Shop", <div key="shop">
      {["Fresh","Kitchen","Mart"].map(name=><Link key={name} to={"/"+name.toLowerCase()} onClick={topOfPage}>{brand.name} {name}</Link>)}
      <Link to="/shop" onClick={topOfPage}>All departments</Link>
    </div>],
    ...groups.map(([title,ids])=>[title,<div key={title}>
      {ids.map(id=>usefulLinks[id]).map(item=><Link key={item.path} to={item.path} onClick={topOfPage}>{item.name}</Link>)}
    </div>])
  ];
  return <footer className="store-directory">
    <div className="directory-inner">
      <div className="directory-intro">
        <Link to="/shop" onClick={topOfPage}><img src={brand.logo} loading="lazy" alt={brand.name}/></Link>
        <strong>{brand.tagline || "Freshness delivered to your doorstep."}</strong>
        <button onClick={topOfPage} aria-label="Back to top">↑</button>
      </div>
      <nav className="directory-shortcuts" aria-label="Quick help">
        <Link to="/account/orders">My orders</Link><Link to="/about/help">Get help</Link><Link to="/about/contact">Contact</Link>
      </nav>
      <nav className="directory-grid" aria-label="Site directory">
        {sections.map(([title,links])=><section key={title}><h2>{title}</h2>{links}</section>)}
      </nav>
      <div className="directory-folds">
        {sections.map(([title,links])=><details key={title}><summary>{title}</summary>{links}</details>)}
      </div>
      {!landing && <details className="directory-cats"><summary>Browse categories</summary>
        {categories.concat({name:"See all",value:"All"}).map(item=><button key={item.value} onClick={()=>window.dispatchEvent(new CustomEvent("organigoCategorySelect",{detail:item.value}))}>{item.name}</button>)}
      </details>}
      <BrandContacts />
      {brand.company && <p>{brand.company}</p>}
      <div className="directory-end"><span>© {new Date().getFullYear()} {brand.name}. {brand.footer}</span><span>Made with care in India</span></div>
    </div>
  </footer>;
}
