import AboutBrand from "../components/AboutBrand";
import {useBrand} from "../branding/brand";
import AboutNav from "./AboutNav";
import { useLocation, useNavigate } from "react-router-dom";
import "../styles/customer/About.css";

function About() {
  const brand = useBrand();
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

        <h1>About {brand.name}</h1>

      </div>

      <AboutNav />
      <div className="about-detail-content">

        <AboutBrand title={corporate ? "About " + brand.name : undefined} />

        <section className="about-section">
          <h3>Who We Are</h3>

          <p>
            {brand.company || brand.name + " is your everyday grocery shopping destination for fresh fruits, vegetables, dairy products, bakery items and daily essentials."}
          </p>
        </section>

        <section className="about-section">
          <h3>Our Mission</h3>

          <p>
            Our mission is to make fresh and quality groceries
            easily accessible to every household with a
            convenient and reliable shopping experience.
          </p>
        </section>

        <section className="about-section">
          <h3>Our Commitment</h3>

          <p>
            We focus on freshness, quality, customer
            satisfaction and convenient doorstep delivery.
          </p>
        </section>

        <section className="about-section">
          <h3>Our Location</h3>

          <p>Chaibasa, Jharkhand, India.</p>
        </section>

        {!corporate && <div className="about-detail-footer">
          &copy; {new Date().getFullYear()} {brand.name}. {brand.footer}
        </div>}

      </div>

    </div>
  );
}

export default About;