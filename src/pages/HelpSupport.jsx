import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import "../styles/HelpSupport.css";

const helpCategories = [
  {
    title: "Orders & Tracking",
    description: "Track orders and check order status",
    icon: "📦",
    link: "/my-orders",
  },
  {
    title: "Delivery & Address",
    description: "Manage delivery addresses",
    icon: "📍",
    link: "/addresses",
  },
  {
    title: "Payments & Refunds",
    description: "Payment and refund information",
    icon: "💳",
    link: "/about/refund",
  },
  {
    title: "Account & Profile",
    description: "Manage your ORGANIGO account",
    icon: "👤",
    link: "/account",
  },
];

const faqs = [
  {
    question: "What is ORGANIGO?",
    answer:
      "ORGANIGO is an online grocery shopping platform focused on fresh fruits, vegetables and daily essentials.",
  },
  {
    question: "Where does ORGANIGO deliver?",
    answer:
      "Our initial delivery service is planned for Chaibasa, Jharkhand. Delivery availability depends on your selected location.",
  },
  {
    question: "How can I place an order?",
    answer:
      "Browse available products, add your favourite items to the cart and proceed to checkout to place your order.",
  },
  {
    question: "How can I track my order?",
    answer:
      "Open the My Orders section to view your orders and check their current status.",
  },
  {
    question: "Can I cancel my order?",
    answer:
      "Cancellation depends on the current order status. Please read our Refund & Cancellation Policy for more information.",
  },
  {
    question: "What should I do if a product is missing or damaged?",
    answer:
      "Keep your Order ID and product details ready. You can report the issue through the official ORGANIGO customer support channel once available.",
  },
];

function HelpSupport() {
  const navigate = useNavigate();

  const [search, setSearch] = useState("");
  const [openFaq, setOpenFaq] = useState(null);

  const filteredFaqs = faqs.filter((faq) =>
    `${faq.question} ${faq.answer}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  return (
    <div className="help-page">
      <header className="help-header">
        <button
          type="button"
          className="help-back"
          onClick={() => navigate(-1)}
          aria-label="Go back"
        >
          ←
        </button>

        <h1>Help & Support</h1>
      </header>

      <main className="help-container">
        <section className="help-hero">
          <div className="help-hero-icon">🌿</div>

          <h2>How can we help you?</h2>

          <p>
            Find answers and get help with your ORGANIGO shopping experience.
          </p>

          <div className="help-search">
            <span>⌕</span>
            <input
              type="search"
              placeholder="Search your questions..."
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setOpenFaq(null);
              }}
              aria-label="Search frequently asked questions"
            />
          </div>
        </section>

        <section className="help-section">
          <div className="help-section-heading">
            <h2>What do you need help with?</h2>
            <p>Choose a category to find relevant information.</p>
          </div>

          <div className="help-category-grid">
            {helpCategories.map((category) => (
              <Link
                to={category.link}
                className="help-category-card"
                key={category.title}
              >
                <span className="help-category-icon">
                  {category.icon}
                </span>

                <span className="help-category-content">
                  <strong>{category.title}</strong>
                  <small>{category.description}</small>
                </span>

                <span className="help-category-arrow">›</span>
              </Link>
            ))}
          </div>
        </section>

        <section className="help-section help-faq-section">
          <div className="help-section-heading">
            <h2>Frequently Asked Questions</h2>
            <p>Quick answers to common questions.</p>
          </div>

          <div className="help-faq-list">
            {filteredFaqs.length > 0 ? (
              filteredFaqs.map((faq, index) => (
                <div className="help-faq-item" key={faq.question}>
                  <button
                    type="button"
                    className="help-faq-question"
                    aria-expanded={openFaq === index}
                    onClick={() =>
                      setOpenFaq(openFaq === index ? null : index)
                    }
                  >
                    <span>{faq.question}</span>
                    <span className="help-faq-arrow">
                      {openFaq === index ? "−" : "+"}
                    </span>
                  </button>

                  {openFaq === index && (
                    <div className="help-faq-answer">
                      {faq.answer}
                    </div>
                  )}
                </div>
              ))
            ) : (
              <div className="help-no-results">
                <span>🔎</span>
                <strong>No matching questions found</strong>
                <p>Try searching with different keywords.</p>
              </div>
            )}
          </div>
        </section>

        <section className="help-policy-card">
          <div>
            <h3>Need information about refunds?</h3>
            <p>Read our cancellation and refund policy.</p>
          </div>

          <Link to="/about/refund">
            View Policy <span>→</span>
          </Link>
        </section>

        <section className="help-contact-card">
          <div className="help-contact-icon">💬</div>

          <h2>Still need help?</h2>

          <p>
            Our official customer support contact details will be published
            here soon. Please keep your Order ID ready for order-related
            assistance.
          </p>

          <span className="help-contact-status">
            Official support channel coming soon
          </span>
        </section>

        <footer className="help-footer">
          <strong>ORGANIGO</strong>
          <p>Freshness • Trust • Convenience</p>
          <small>© {new Date().getFullYear()} ORGANIGO. All Rights Reserved.</small>
        </footer>
      </main>
    </div>
  );
}

export default HelpSupport;
