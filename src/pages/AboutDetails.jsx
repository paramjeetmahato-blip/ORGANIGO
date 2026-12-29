import useWebsiteContent from "../hooks/useWebsiteContent";
import PublishedWebsiteContent from "../components/website/PublishedWebsiteContent";
import AboutBrand from "../components/AboutBrand";
import {useBrand} from "../branding/brand";
import Licenses from "../components/Licenses";
import AboutNav from "./AboutNav";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import "../styles/customer/About.css";

import { isInfoPage } from "../services/websiteContentApi";
import BrandContacts from "../branding/BrandContacts";

function AboutDetails() {
  const brand = useBrand();
  const navigate = useNavigate();
  const corporate = useLocation().pathname.split("/")[1] === "about";
  const { section } = useParams();

  const { content: published, loading, error, retry } = useWebsiteContent(section);
  const title = published?.title || brand.name;

  if (!isInfoPage(section) || section === "overview") {
    return (
      <div className="about-page">
        <div className="about-header">
          <button
            className="about-back"
            onClick={() => navigate(corporate ? "/about" : "/account/about")}
            aria-label="Go back"
          >
            &larr;
          </button>

          <h1>Page Not Found</h1>
        </div>

        <div className="about-content">
          <p>This page is not available.</p>
          {corporate && <Link to="/about">Return to About {brand.name}</Link>}
        </div>
      </div>
    );
  }

  return (
    <div className="about-page">

      {/* PAGE HEADER */}
      <div className="about-header">
        <button
          className="about-back"
          onClick={() => navigate(-1)}
          aria-label="Go back"
        >
          &larr;
          </button>

        <h1>{title}</h1>
      </div>

      {/* PAGE CONTENT */}
      <AboutNav />
      <div className="about-detail-content" data-info-page={section}>

        {/* ORGANIGO BRAND CARD */}
        <AboutBrand title={corporate ? title : undefined} />

        {section === "licenses" && published?.sections.length === 0 && <Licenses />}

        {loading ? <p role="status">Loading page…</p> : error || !published ?
            <p role="alert">This page could not be loaded. <button onClick={retry}>Try again</button></p> :
            <><PublishedWebsiteContent content={published} showTitle={false} />
            {published.publishedAt && <p className="published-page-meta">Published {new Date(published.publishedAt).toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata",day:"numeric",month:"long",year:"numeric"})}{Number.isInteger(published.version) && " · Version "+published.version}</p>}</>}
        {section === "contact" && <BrandContacts />}
        {["help","contact","order-support","faqs"].includes(section) &&
          <nav className="corporate-actions"><Link to="/account/support">Help &amp; Support</Link></nav>}
        {["fresh", "kitchen", "mart"].includes(section) && (
          <nav
            className="corporate-actions"
            aria-label="Start shopping"
          >
            <Link to={"/" + section}>
              Explore {{fresh:"Harvest",kitchen:"Feast",mart:"Mart"}[section]}
            </Link>

            <Link to={corporate ? "/about" : "/account/about"}>
              Company Overview
            </Link>
          </nav>
        )}


        {corporate && ["careers", "partner"].includes(section) && (
          <nav className="corporate-actions" aria-label="Next steps">
            <Link to="/about/contact">Contact information</Link>
            <Link to="/about">About {brand.name}</Link>
          </nav>
        )}

        {/* FOOTER */}
        {!corporate && <div className="about-detail-footer">
          &copy; {new Date().getFullYear()} {brand.name}. {brand.footer}
        </div>}

      </div>
    </div>
  );
}

export default AboutDetails;
