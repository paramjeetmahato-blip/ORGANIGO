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
  const {content: published} = useWebsiteContent("overview");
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
          {/* V147_DYNAMIC_COMPANY_OVERVIEW */}

          {published ? <PublishedWebsiteContent content={published} showTitle={false} /> : <>
            <h2>What are you cooking today?</h2>
          <p>{brand.company || `At ${brand.name}, we start with a familiar question in Indian homes. What do we need for the next meal? Sometimes it is just coriander and a few tomatoes. On other days it is a week of groceries or a lunch you do not have time to cook.`}</p>
          <p>Our starting point is Chaibasa, Jharkhand. We bring produce, meals and everyday essentials into one place so you can shop around your plans. Choose a delivery address first to see what is available near you.</p>
          <h2>Three ways to shop</h2>
          <section>
            <h3><Link to="/fresh">Fresh &rarr;</Link></h3>
            <p>Start with fruit for breakfast or vegetables for a family dinner. Compare weights and pack sizes before you choose. For a quicker start in the kitchen, look for cut or peeled produce when listed. Check the product details to see which preparation options are available.</p>
          </section>
          <section>
            <h3><Link to="/kitchen">Kitchen &rarr;</Link></h3>
            <p>On busy mornings, check the local menu for lunch, tiffin, salad and juice options. Read the portion details and what comes with each meal. Menus depend on the kitchens serving your area, so a favourite dish may not be available every day.</p>
          </section>
          <section>
            <h3><Link to="/mart">Mart &rarr;</Link></h3>
            <p>Build your pantry around the meals you make most often. Look for staples such as atta, rice, dal and oil, then add household essentials. Compare the pack size as well as the price, especially when shopping for several people.</p>
          </section>
          <h2>From your neighbourhood to your door</h2>
          <p>Your location helps us check which stores can serve you. A change of address can change the selection. Before placing an order, review the quantities, delivery details, charges and payment options shown at checkout.</p>
          <h2>After you order</h2>
          <p>Sign in with the mobile number you used at checkout. Open <Link to="/account/orders">My Orders</Link> to check the latest status or revisit a purchase. You can also update your <Link to="/account/addresses">saved addresses</Link> for future deliveries.</p>
          <h2>Something missing or different?</h2>
          <p>Contact <Link to="/about/help">customer support</Link> with your order number, the item name and a brief description. If an item arrived damaged, keep a photo of it and its packaging. Never share an OTP, card PIN or password with anyone offering help.</p>
          </>}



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