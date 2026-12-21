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

/* =========================================
   PROFESSIONAL SVG ICONS
========================================= */

function FooterIcon({ name }) {
  const paths = {
    location: (
      <>
        <path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" />
        <circle cx="12" cy="10" r="2.5" />
      </>
    ),

    phone: (
      <>
        <rect x="6" y="2" width="12" height="20" rx="3" />
        <path d="M10 5h4M11 18h2" />
      </>
    ),

    arrow: (
      <>
        <path d="M7 17 17 7M7 7h10v10" />
      </>
    ),

    leaf: (
      <>
        <path d="M20 4c-8 0-14 4-14 11a5 5 0 0 0 5 5c7 0 11-6 9-16Z" />
        <path d="M4 21c3-6 7-9 13-13" />
      </>
    ),

    top: (
      <>
        <path d="m6 14 6-6 6 6" />
      </>
    ),
  };

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}

/* =========================================
   FOOTER COMPONENT
========================================= */

function Footer() {
  const brand = useBrand();

  const selectCategory = (category) => {
    window.dispatchEvent(
      new CustomEvent("organigoCategorySelect", {
        detail: category,
      })
    );
  };

  const scrollToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  const departments=<nav className="footer-departments" aria-label="Shop departments">
    <Link to="/fresh" onClick={scrollToTop}>Fresh</Link>
    <Link to="/kitchen" onClick={scrollToTop}>Kitchen</Link>
    <Link to="/mart" onClick={scrollToTop}>Mart</Link>
  </nav>;
  return (
    <footer className="organigo-footer">
      {/* MOBILE BRAND FOOTER */}

<div className="og-mobile-brand-footer">

  <div className="market-signature">
    <div className="signature-title">
      <h2>{brand.tagline || brand.name}</h2>
      <svg viewBox="0 0 94 102" aria-hidden="true">
        <path fill="#194c32" d="M46 33Q14 36 7 8Q36 3 46 33"/>
        <path fill="#448b48" d="M47 32Q48 3 79 2Q77 29 47 32"/>
        <circle cx="47" cy="62" r="37" fill="var(--brand-secondary,#ff8a00)"/>
        <path d="M30 61a18 18 0 0 0 34 0" stroke="#194c32" strokeWidth="4" strokeLinecap="round" fill="none"/>
      </svg>
    </div>
    <div className="signature-actions">
      <Link to="/shop" onClick={scrollToTop}><img src={brand.logo} alt={brand.name} loading="lazy" /></Link>
      <button type="button" onClick={scrollToTop}>Back to top <FooterIcon name="top"/></button>
    </div>
  </div>

  {departments}
  <nav className="footer-help" aria-label="Customer care">
    <Link to="/about/delivery">Delivery</Link>
    <Link to="/about/help">Get help</Link>
    <Link to="/about/privacy">Privacy</Link>
  </nav>
  <details className="og-mobile-footer-details">

    <summary>
      <span>About, support &amp; policies</span>
      <span className="og-mobile-expand-icon" />
    </summary>

    <div className="og-mobile-expanded-content">
      <BrandContacts />
      {brand.company && <p>{brand.company}</p>}

      <h3>Useful Links</h3>

      <div className="og-mobile-footer-grid">

        {usefulLinks.map((item) => (
          <Link
            key={item.path}
            to={item.path}
            target="_blank"
            rel="noopener noreferrer"
          >
            {item.name}
          </Link>
        ))}

      </div>

      <h3>Categories</h3>

      <div className="og-mobile-footer-grid">

        {categories.map((item) => (
          <button
            key={item.value}
            type="button"
            onClick={() => selectCategory(item.value)}
          >
            {item.name}
          </button>
        ))}

      </div>

      <div className="og-mobile-footer-copyright">
          &copy; {new Date().getFullYear()} {brand.name}.
        {brand.footer}
      </div>

    </div>

  </details>

</div>

      <div className="og-footer-container">

        {/* MAIN FOOTER LINKS */}

        {departments}
        <div className="og-footer-main">

          {/* USEFUL LINKS */}

          <section className="og-footer-useful">

            <h2>Useful Links</h2>

            <div className="og-footer-useful-grid">

              {usefulLinks.map((item) => (
               <Link
  key={item.path}
  to={item.path}
  target="_blank"
  rel="noopener noreferrer"
>
  {item.name}
</Link>
              ))}

            </div>

          </section>

          {/* CATEGORIES */}

          <section className="og-footer-categories">

            <div className="og-footer-heading">

              <h2>Categories</h2>

              <button
                type="button"
                className="og-footer-see-all"
                onClick={() => selectCategory("All")}
              >
                See all
                <FooterIcon name="arrow" />
              </button>

            </div>

            <div className="og-footer-category-grid">

              {categories.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => selectCategory(item.value)}
                >
                  {item.name}
                </button>
              ))}

            </div>

          </section>

        </div>

        {/* BRAND AND APP INFORMATION */}

        <div className="og-footer-information">

          <div className="og-footer-brand">

            <Link to="/" onClick={scrollToTop}>

              <img
                src={brand.logo} loading="lazy"
                alt={brand.name}
              />

            </Link>

            <p>{brand.tagline}</p>

          </div>

          <button
            type="button"
            className="og-footer-back-top"
            onClick={scrollToTop}
            aria-label="Back to top"
          >
            <FooterIcon name="top" />
          </button>

        </div>

        {/* COMPANY DESCRIPTION */}

        <div className="og-footer-description">

          <FooterIcon name="leaf" />

          <p>
            {brand.company || brand.name + " is your everyday destination for fresh produce and grocery essentials."}
          </p>

        </div>

        {/* COPYRIGHT */}

        <BrandContacts />
        <div className="og-footer-bottom">

          <p>
              &copy; {new Date().getFullYear()} {brand.name}.
            {brand.footer}
          </p>

          <span>
            {brand.name}
          </span>

        </div>

      </div>

    </footer>
  );
}

export default Footer;