import useWebsiteContent from "../hooks/useWebsiteContent";
import PublishedWebsiteContent from "../components/website/PublishedWebsiteContent";
import AboutBrand from "../components/AboutBrand";
import {useBrand} from "../branding/brand";
import AboutNav from "./AboutNav";
import BrandContacts from "../branding/BrandContacts";
import { Link, useLocation, useNavigate } from "react-router-dom";
import "../styles/customer/About.css";

function About() {
  const brand = useBrand();
  const {content: published, loading, error, retry} = useWebsiteContent("overview");
  const title = published?.title ?? "About " + brand.name;
  const navigate = useNavigate();
  const corporate = useLocation().pathname.split("/")[1] === "about";

  return (
    <div className="about-page">

      <div className="about-header">

        <button
          className="about-back" aria-label="Go back"
          onClick={() => navigate(-1)}
        >
          &larr;
        </button>

        <h1>{title}</h1>

      </div>

      <AboutNav />
      <div className="about-detail-content">

        <AboutBrand title={corporate ? title : undefined} />

        <article className="market-story">
          {loading ? <p role="status">Loading page…</p> : error || !published ?
            <p role="alert">This page could not be loaded. <button onClick={retry}>Try again</button></p> :
            <PublishedWebsiteContent content={published} showTitle={false} />}
          <BrandContacts />
          <Link className="story-shop" to="/shop">Explore your local selection &rarr;</Link>
        </article>

        {!corporate && <div className="about-detail-footer">
          &copy; {new Date().getFullYear()} {brand.name}. {brand.footer}
        </div>}

      </div>

    </div>
  );
}

export default About;
