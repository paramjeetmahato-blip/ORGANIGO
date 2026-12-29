import { useBrand } from "../../branding/brand";
import { useEffect } from "react";
import { Outlet, useLocation, Link } from "react-router-dom";

import CorporateHeader from "../components/CorporateHeader";
import "../../styles/corporate/CorporateLayout.css";

function CorporateLayout() {
  const brand = useBrand();
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="og-corporate-layout">

      <CorporateHeader />

      <main className="og-corporate-main">
        <Outlet />
      </main>

      <footer className="og-corporate-footer">

        <div className="og-corporate-footer-inner">

          <Link to="/" className="og-corporate-footer-logo">
            <img
              src={brand.logo}
              alt={brand.name}
            />
          </Link>

          <div className="og-corporate-footer-links">

            <Link to="/about">About Us</Link>

            <Link to="/about/contact">Contact Us</Link>

            <Link to="/about/privacy">Privacy</Link>

            <Link to="/about/terms">Terms</Link>

            <Link to="/shop">Shop Now</Link>

          </div>

          <p>
            © {new Date().getFullYear()} {brand.name}.
            {brand.footer}
          </p>

        </div>

      </footer>

    </div>
  );
}

export default CorporateLayout;