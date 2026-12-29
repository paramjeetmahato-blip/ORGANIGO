import useWebsiteContent from "../hooks/useWebsiteContent";
import PublishedWebsiteContent from "./website/PublishedWebsiteContent";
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
function FooterIcon({name}) {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{name === "orders" ? <><path d="m3 7 9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10"/></> : name === "help" ? <><path d="M3 14v-3a9 9 0 0 1 18 0v3M3 12h4v7H5a2 2 0 0 1-2-2zM21 12h-4v7h2a2 2 0 0 0 2-2zM17 19q0 3-5 3"/></> : <path d="M7 3H4q-2 0-1 4c2 7 7 12 14 14q4 1 4-1v-3l-5-2-2 2q-5-2-7-7l2-2z"/>}</svg>;
}
function topOfPage() {
  window.scrollTo({top:0,behavior:"smooth"});
}

export default function Footer({landing=false}) {
  const brand=useBrand();
  const {content} = useWebsiteContent("footer");
  const sections=[
    ["Shop", <div key="shop">
      {["Fresh","Kitchen","Mart"].map(name=><Link key={name} to={"/"+name.toLowerCase()} onClick={topOfPage}>{brand.name} {name}</Link>)}
      <Link to="/shop" onClick={topOfPage}>All departments</Link>
    </div>],
    ...groups.map(([title,ids])=>[title,<div key={title}>
      {ids.map(id=>usefulLinks[id]).map(item=><Link key={item.path} to={item.path} onClick={topOfPage}>{content?.titles?.[item.path.split("/")[2] || "overview"] || item.name}</Link>)}
    </div>])
  ];
  return <footer className="store-directory">
    <div className="directory-inner">
      <div className="directory-intro">
        <Link to="/shop" onClick={topOfPage}><img src={brand.logo} width={300} height={100} loading="lazy" alt={brand.name}/></Link>
        <strong>{brand.tagline}</strong>
        <button onClick={topOfPage} aria-label="Back to top">↑</button>
      </div>
      <nav className="directory-shortcuts" aria-label="Quick help">
        <Link to="/account/orders"><FooterIcon name="orders"/>My orders</Link><Link to="/about/help"><FooterIcon name="help"/>Get help</Link><Link to="/about/contact"><FooterIcon name="contact"/>Contact</Link>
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
      <PublishedWebsiteContent content={content} showTitle={false} />
      <div className="directory-end"><span>© {new Date().getFullYear()} {brand.name}. {brand.footer}</span></div>
    </div>
  </footer>;
}
