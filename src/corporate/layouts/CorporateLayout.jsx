import { useEffect } from "react";
import { Outlet, useLocation, Link } from "react-router-dom";

import CorporateHeader from "../components/CorporateHeader";
import "../styles/CorporateLayout.css";

const heroTitles = {
  careers: ["Grow with ORGANIGO", "Explore our vision for a team that brings fresh groceries closer to every household."],
  partner: ["Grow together", "Discover our approach to working with local farmers, suppliers and businesses."],
  contact: ["Contact us", "Find information about contacting ORGANIGO."],
  help: ["How can we help?", "Information about shopping, accounts and orders."],
  faqs: ["Frequently asked questions", "Find answers to common questions about ORGANIGO."],
  "order-support": ["Order support", "Find guidance on order-related issues."],
  delivery: ["Delivery information", "Learn about our planned service area and delivery process."],
  privacy: ["Privacy policy", "Learn how customer information may be handled."],
  terms: ["Terms of service", "Understand the conditions for using ORGANIGO."],
  refund: ["Refund & cancellation policy", "Information about cancellation and refund requests."],
  licenses: ["Licenses and registrations", "Business registration information."],
  "open-source": ["Open source libraries", "Technologies used to build ORGANIGO."],
};

function CorporateHero({ pathname }) {
  const section = pathname.split("/").filter(Boolean)[1];
  const [title, description] = section
    ? (Object.hasOwn(heroTitles, section) ? heroTitles[section] : ["Page not found", "Explore our other information pages."])
    : ["Freshness for every household", "Discover ORGANIGO, our mission and our commitment to convenient grocery shopping."];

  return (
    <section className="og-corporate-hero">
      <div className="og-corporate-hero-inner">
        <div>
          <span className="og-corporate-eyebrow">ORGANIGO</span>
          <h1>{title}</h1>
          <p>{description}</p>
          <Link to={section ? "/about" : "/"} className="og-corporate-hero-link">
            {section ? "About ORGANIGO" : "Explore groceries"} <span aria-hidden="true">→</span>
          </Link>
        </div>
        <svg className="og-corporate-hero-art" viewBox="0 0 320 240" aria-hidden="true">
          <circle cx="165" cy="120" r="105" fill="#fff" opacity=".55" />
          <path d="M102 103c-16-30 5-53 34-43 15 5 20 23 18 40" fill="#66a84c" />
          <path d="M159 105c-17-32 9-66 39-48 14 9 14 30 4 48" fill="#168b45" />
          <path d="M220 110c-15-20-9-42 10-47 24-6 34 21 16 45" fill="#ff851b" />
          <path d="M87 103h153l-14 108H101Z" fill="#f0c58a" stroke="#a96c37" strokeWidth="2" />
          <path d="M130 105V86a33 33 0 0 1 66 0v19" fill="none" stroke="#80532c" strokeWidth="7" strokeLinecap="round" />
          <path d="M164 184c-22-20-16-43 20-46 1 27-5 43-20 46Z" fill="#168b45" />
          <path d="M148 189l27-35" stroke="#168b45" strokeWidth="4" strokeLinecap="round" />
        </svg>
      </div>
    </section>
  );
}

function CorporateLayout() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="og-corporate-layout">

      <CorporateHeader />

      <main className="og-corporate-main">
        <CorporateHero pathname={pathname} />
        <Outlet />
      </main>

      <footer className="og-corporate-footer">

        <div className="og-corporate-footer-inner">

          <Link to="/" className="og-corporate-footer-logo">
            <img
              src="/organigo-final.png"
              alt="ORGANIGO"
            />
          </Link>

          <div className="og-corporate-footer-links">

            <Link to="/about">About Us</Link>

            <Link to="/about/contact">Contact Us</Link>

            <Link to="/about/privacy">Privacy</Link>

            <Link to="/about/terms">Terms</Link>

            <Link to="/">Shop Now</Link>

          </div>

          <p>
            © {new Date().getFullYear()} ORGANIGO.
            All rights reserved.
          </p>

        </div>

      </footer>

    </div>
  );
}

export default CorporateLayout;