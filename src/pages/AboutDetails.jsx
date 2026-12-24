import useWebsiteContent from "../hooks/useWebsiteContent";
import PublishedWebsiteContent from "../components/website/PublishedWebsiteContent";
import AboutBrand from "../components/AboutBrand";
import {useBrand} from "../branding/brand";
import Licenses from "../components/Licenses";
import AboutNav from "./AboutNav";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import "../styles/customer/About.css";

// ======================================
// ORGANIGO - ALL INFORMATION PAGES
// ======================================

const aboutContent = {

  // V147_DEPARTMENT_INFORMATION

  fresh: {
    title: "ORGANIGO Fresh",
    sections: [
      {
        heading: "Fresh Fruits and Vegetables",
        text: "Explore seasonal fruits, vegetables and available preparation options."
      },
      {
        heading: "Cutting and Peeling",
        text: "Selected products may offer cutting and peeling services. Check product details for availability and applicable charges."
      },
      {
        heading: "Hygiene and Packaging",
        text: "Our aim is to maintain cleanliness during preparation, handling and packaging."
      }
    ]
  },

  kitchen: {
    title: "ORGANIGO Kitchen",
    sections: [
      {
        heading: "Meals for Everyday Needs",
        text: "Explore available meals, lunch, tiffin, salads and juices."
      },
      {
        heading: "Local Kitchen Partners",
        text: "Available menus may include food from our kitchen and participating hotels, restaurants and dhabas."
      },
      {
        heading: "Food Preparation",
        text: "Check menu details, portion sizes and availability before ordering."
      }
    ]
  },

  mart: {
    title: "ORGANIGO Mart",
    sections: [
      {
        heading: "Everyday Grocery Essentials",
        text: "Explore groceries, packaged products and household essentials."
      },
      {
        heading: "Local Partner Stores",
        text: "Product availability depends on participating stores serving your selected delivery location."
      },
      {
        heading: "Convenient Shopping",
        text: "Compare available products, pack sizes and prices before placing your order."
      }
    ]
  },

    // CAREERS

  careers: {
    title: "Careers at ORGANIGO",

    sections: [
      {
        heading: "Grow With ORGANIGO",
        text: "We aim to build a team focused on fresh groceries, customer satisfaction and reliable delivery.",
      },
      {
        heading: "Career Opportunities",
        text: "Future opportunities may include store operations, inventory management, customer support and delivery services.",
      },
      {
        heading: "Current Openings",
        text: "Verified job openings and application details will be published here when available.",
      },
    ],
  },

  // PARTNER WITH US

  partner: {
    title: "Partner With ORGANIGO",

    sections: [
      {
        heading: "Grow Together",
        text: "ORGANIGO aims to build relationships with local farmers, suppliers and grocery businesses.",
      },
      {
        heading: "Farmers and Suppliers",
        text: "We aim to work with suppliers who focus on freshness, quality and reliable product availability.",
      },
      {
        heading: "Business Partnerships",
        text: "Partnership opportunities and eligibility details will be published as our business expands.",
      },
      {
        heading: "Become a Partner",
        text: "Official partnership enquiry details will be published when available.",
      },
    ],
  },
  // TERMS OF SERVICE
  terms: {
    title: "Terms of Service",
    sections: [
      {
        heading: "1. Introduction",
        text: "Welcome to ORGANIGO. These terms explain the conditions for using our grocery ordering platform.",
      },
      {
        heading: "2. Using ORGANIGO",
        text: "Customers can browse available products, add products to their cart and place orders through the platform. Please provide accurate contact and delivery information.",
      },
      {
        heading: "3. Product Availability",
        text: "All products are subject to availability. Prices, product details and stock may change without prior notice.",
      },
      {
        heading: "4. Orders",
        text: "An order is subject to confirmation by ORGANIGO. We may contact customers if a product is unavailable or an order requires clarification.",
      },
      {
        heading: "5. Delivery",
        text: "Delivery time may vary depending on location, product availability, weather and operational conditions.",
      },
      {
        heading: "6. Customer Responsibility",
        text: "Customers should provide correct delivery details and remain available to receive their orders.",
      },
      {
        heading: "7. Changes to Terms",
        text: "ORGANIGO may update these terms when required. Updated terms will be published on this page.",
      },
    ],
  },

  // PRIVACY POLICY
  privacy: {
    title: "Privacy Policy",
    sections: [
      {
        heading: "1. Information We Collect",
        text: "ORGANIGO may collect information such as your name, mobile number, delivery address, order details and account information.",
      },
      {
        heading: "2. How We Use Information",
        text: "Information is used to manage accounts, process orders, arrange deliveries, provide customer support and improve our services.",
      },
      {
        heading: "3. Information Sharing",
        text: "Relevant order and delivery information may be shared with authorized personnel involved in fulfilling your order.",
      },
      {
        heading: "4. Data Security",
        text: "We take reasonable steps to protect customer information against unauthorized access, misuse or disclosure.",
      },
      {
        heading: "5. Data Retention",
        text: "Information may be retained for as long as necessary for order management, business operations and applicable legal requirements.",
      },
      {
        heading: "6. Contact",
        text: "For privacy-related questions, please contact ORGANIGO through its official customer support channel once published.",
      },
    ],
  },

  // REFUND & CANCELLATION
  refund: {
    title: "Refund & Cancellation Policy",
    sections: [
      {
        heading: "1. Order Cancellation",
        text: "Customers may request cancellation before an order is dispatched. Cancellation may not be possible after dispatch.",
      },
      {
        heading: "2. Damaged or Incorrect Products",
        text: "If you receive a damaged, defective or incorrect product, contact customer support as soon as possible with your order details.",
      },
      {
        heading: "3. Missing Products",
        text: "If an item is missing from your order, report the issue to customer support for verification.",
      },
      {
        heading: "4. Refund Processing",
        text: "Approved refunds will be processed through the applicable payment method or another mutually agreed method.",
      },
      {
        heading: "5. Cash on Delivery",
        text: "For cash-on-delivery orders, any approved refund will be coordinated through customer support.",
      },
      {
        heading: "6. Important Note",
        text: "Refund eligibility and timelines will depend on order status, the nature of the complaint and applicable consumer protection requirements.",
      },
    ],
  },

  // HELP CENTER
  help: {
    title: "Help Center",
    sections: [
      {
        heading: "How can we help you?",
        text: "ORGANIGO is here to help you with products, orders, payments and deliveries.",
      },
      {
        heading: "Shopping Help",
        text: "Browse fresh products, add your favourite items to cart and place your order.",
      },
      {
        heading: "Account Help",
        text: "Sign in to manage your account, addresses and order history.",
      },
      {
        heading: "Need More Help?",
        text: "Please contact ORGANIGO customer support when the official support channel becomes available.",
      },
    ],
  },

  // FREQUENTLY ASKED QUESTIONS
  faqs: {
    title: "Frequently Asked Questions",
    sections: [
      {
        heading: "1. What is ORGANIGO?",
        text: "ORGANIGO is a grocery shopping platform for fresh fruits, vegetables and daily essentials.",
      },
      {
        heading: "2. Where does ORGANIGO deliver?",
        text: "Our initial delivery service is planned for Chaibasa, Jharkhand.",
      },
      {
        heading: "3. How can I place an order?",
        text: "Browse products, add them to your cart and proceed to checkout.",
      },
      {
        heading: "4. How can I track my order?",
        text: "You can check your order status from the My Orders section.",
      },
      {
        heading: "5. Can I cancel my order?",
        text: "Cancellation depends on the current order status. Please refer to our Refund & Cancellation Policy.",
      },
    ],
  },

  // ORDER SUPPORT
  "order-support": {
    title: "Order Support",
    sections: [
      {
        heading: "Order Assistance",
        text: "For assistance with an order, keep your Order ID ready.",
      },
      {
        heading: "Missing Products",
        text: "Contact customer support if any product is missing from your delivery.",
      },
      {
        heading: "Damaged Products",
        text: "Report damaged or incorrect products as soon as possible.",
      },
      {
        heading: "Order Status",
        text: "Visit My Orders to check your order status.",
      },
    ],
  },

  // DELIVERY INFORMATION
  delivery: {
    title: "Delivery Information",
    sections: [
      {
        heading: "Delivery Location",
        text: "ORGANIGO is initially planned to serve customers in Chaibasa, Jharkhand.",
      },
      {
        heading: "Delivery Time",
        text: "Delivery times may vary depending on location, product availability and operational conditions.",
      },
      {
        heading: "Delivery Charges",
        text: "Applicable delivery charges, if any, will be displayed during checkout.",
      },
      {
        heading: "Receiving Your Order",
        text: "Please ensure that someone is available at the delivery address to receive the order.",
      },
    ],
  },

  // OPEN SOURCE LIBRARIES
  "open-source": {
    title: "Open Source Libraries",
    sections: [
      {
        heading: "React",
        text: "Used to build the ORGANIGO user interface.",
      },
      {
        heading: "React Router",
        text: "Used for navigation between application pages.",
      },
      {
        heading: "Vite",
        text: "Used as the frontend development and build tool.",
      },
      {
        heading: "Express",
        text: "Used for backend API development.",
      },
      {
        heading: "Mongoose",
        text: "Used to interact with MongoDB databases.",
      },
    ],
  },

  // LICENSES AND REGISTRATIONS
  licenses: {
    title: "Licenses and Registrations",
    sections: [],
  },

  // CONTACT US
  contact: {
    title: "Contact Us",
    sections: [
      {
        heading: "Customer Support",
        text: "For help with orders, delivery, products or account-related issues, please use the official ORGANIGO support channel once it is available.",
      },
      {
        heading: "Order Support",
        text: "Please keep your order ID ready when contacting support about an order.",
      },
      {
        heading: "Business Address",
        text: "Official business address: To be added.",
      },
      {
        heading: "Email",
        text: "Official support email: To be added.",
      },
      {
        heading: "Phone",
        text: "Official customer support number: To be added.",
      },
    ],
  },
};

// ======================================
// ABOUT DETAILS PAGE
// ======================================

function AboutDetails() {
  const brand = useBrand();
  const navigate = useNavigate();
  const corporate = useLocation().pathname.split("/")[1] === "about";
  const { section } = useParams();

  const content = Object.hasOwn(aboutContent, section) ? aboutContent[section] : null;
  const { content: published } = useWebsiteContent(section);
  const title = published?.title ?? content?.title?.replaceAll("ORGANIGO", () => brand.name);

  // PAGE NOT FOUND
  if (!content) {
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
      <div className="about-detail-content">

        {/* ORGANIGO BRAND CARD */}
        <AboutBrand title={corporate ? title : undefined} />

        {section === "licenses" && <Licenses />}

        {/* V147_DYNAMIC_ABOUT_DETAILS */}

        {published ? <PublishedWebsiteContent content={published} showTitle={false} /> : (
          content.sections.map((item, index) => (
          <section className="about-section" key={index}>
            <h3>{item.heading?.replaceAll("ORGANIGO",()=>brand.name)}</h3>

            <p>{item.text?.replaceAll("ORGANIGO",()=>brand.name)}</p>
          </section>
        )))}

        {["fresh", "kitchen", "mart"].includes(section) && (
          <nav
            className="corporate-actions"
            aria-label="Start shopping"
          >
            <Link to={"/" + section}>
              Explore {section.charAt(0).toUpperCase() +
                section.slice(1)}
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
