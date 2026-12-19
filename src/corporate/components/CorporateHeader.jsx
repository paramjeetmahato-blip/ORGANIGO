import { useBrand } from "../../branding/brand";
import { useState } from "react";
import { Link, NavLink } from "react-router-dom";
import "../../styles/corporate/CorporateHeader.css";

const mainLinks = [
  { name: "Home", path: "/" },
  { name: "About", path: "/about" },
  { name: "Careers", path: "/about/careers" },
  { name: "Partner", path: "/about/partner" },
];

const menuLinks = [
  { name: "Contact Us", path: "/about/contact" },
  { name: "Help Center", path: "/about/help" },
  { name: "FAQs", path: "/about/faqs" },
  { name: "Delivery Information", path: "/about/delivery" },
  { name: "Privacy Policy", path: "/about/privacy" },
  { name: "Terms & Conditions", path: "/about/terms" },
  { name: "Refund & Cancellation", path: "/about/refund" },
  { name: "Licenses & Registrations", path: "/about/licenses" },
];

function CorporateHeader() {
  const brand = useBrand();
  const [menuOpen, setMenuOpen] = useState(false);

  const closeMenu = () => setMenuOpen(false);

  return (
    <header className="og-corporate-header">

      <div className="og-corporate-header-inner">

        <Link
          to="/"
          className="og-corporate-logo"
          onClick={closeMenu}
        >
          <img
            src={brand.logo}
            alt={brand.name}
          />
        </Link>

        <nav
          className="og-corporate-navigation"
          aria-label="Corporate navigation"
        >
          {mainLinks.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              end
              onClick={closeMenu}
            >
              {item.name}
            </NavLink>
          ))}
        </nav>

        <button
          type="button"
          className="og-corporate-menu-button"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          aria-expanded={menuOpen}
          aria-controls="og-corporate-menu"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            aria-hidden="true"
          >
            {menuOpen ? (
              <path d="M6 6l12 12M18 6 6 18" />
            ) : (
              <path d="M3 6h18M3 12h18M3 18h18" />
            )}
          </svg>
        </button>

      </div>

      {menuOpen && (
        <>
          <button
            type="button"
            className="og-corporate-menu-backdrop"
            onClick={closeMenu}
            aria-label="Close navigation menu"
          />

          <nav
            id="og-corporate-menu"
            className="og-corporate-menu-panel"
            aria-label="More information"
          >
            <h3>Explore {brand.name}</h3>

            <div className="og-corporate-mobile-links">
              {mainLinks.map((item) => (
                <Link
                  key={item.path}
                  to={item.path}
                  onClick={closeMenu}
                >
                  {item.name}
                </Link>
              ))}
            </div>

            {menuLinks.map((item) => (
              <Link
                key={item.path}
                to={item.path}
                onClick={closeMenu}
              >
                {item.name}
                <span aria-hidden="true">›</span>
              </Link>
            ))}
          </nav>
        </>
      )}

    </header>
  );
}

export default CorporateHeader;