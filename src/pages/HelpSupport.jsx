import {Conversation} from "../components/SupportConversation";
import {getUser,getToken} from "../utils/auth";
import {useBrand} from "../branding/brand";
import BrandContacts from "../branding/BrandContacts";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import "../styles/customer/HelpSupport.css";

const topics = [
  [/refund|payment|paisa|paise|upi|charged/i, "Check the refund policy and keep your order ID and payment reference handy.", "/about/refund", "Refund policy"],
  [/cancel|radd/i, "Open your order and choose Cancel if it is still available. This chat cannot cancel orders.", "/account/orders", "My orders"],
  [/missing|wrong|damaged|kharab|galat|kam mila/i, "Keep your order ID and a photo of the items. Check contact options to report the issue. This chat does not file a complaint.", "/about/contact", "Contact options"],
  [/address|location|pata|pin code/i, "Add or edit your address, check the map pin and save it before checkout.", "/account/addresses", "Manage addresses"],
  [/place order|order kaise|checkout|cart/i, "Add items to your cart, select a delivery address, then review payment and confirm.", "/cart", "View cart"],
  [/track|status|order|late|kab|kaha|nahi aaya/i, "Open My Orders and select your order to see its latest status.", "/account/orders", "My orders"],
  [/delivery|deliver|city|area/i, "Select your location at the top of the shop to check delivery availability.", "/", "Check location"],
  [/login|otp|sign in/i, "Check your mobile number and use Resend when the timer ends. Never share your OTP.", "/login", "Sign in"],
];

function SupportChat() {
  const brand=useBrand();
  const [live,setLive]=useState(false);
  const [messages, setMessages] = useState([]);
  const log = useRef(null);
  useEffect(() => {
    if(log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages,live]);

  function ask(value) {
    const question = value.trim();
    if (!question) return;
    const [, answer, path, label] = topics.find(([pattern]) => pattern.test(question))
      || [null, "Try tracking, refunds, cancellation or address help. For other questions, check our contact page.", "/about/contact", "Contact options"];
    setMessages(previous => [...previous, { question, answer, path, label }]);
  }

  return (
    <section className="support-chat" aria-label="Customer support">
      <h2>Chat with {brand.name}</h2>
      <div className="care-modes">
        <button aria-pressed={!live} onClick={()=>setLive(false)}>Quick answers</button>
        <button aria-pressed={live} onClick={()=>setLive(true)}>Live chat</button>
      </div>
      {live ? (getToken() && getUser()?.role==="customer" ? <Conversation/> :
        <Link to="/login" state={{from:"/account/support"}}>Sign in for live chat</Link>) : <>
      <small>Automated answers in English or Hinglish. Never share OTPs or payment details.</small>
      <div role="log" aria-label="Help conversation" ref={log}>
        <p>What can I help you with? Ask in English or Hinglish.</p>
        {messages.map(({question, answer, path, label}, index) => (
          <div key={index}>
            <p className="question">{question}</p>
            <p>{answer} <Link to={path}>{label}</Link></p>
          </div>
        ))}
      </div>
      <div className="chat-options">
        {["Track order", "Refund", "Change address", "Cancel order"].map(text =>
          <button key={text} type="button" onClick={() => ask(text)}>{text}</button>)}
      </div>
      <form onSubmit={event => {
        event.preventDefault();
        ask(event.currentTarget.elements.question.value);
        event.currentTarget.reset();
      }}>
        <input name="question" aria-label="Your question" autoComplete="off" maxLength={300} required placeholder="Order kab aayega?" />
        <button type="submit">Send</button>
      </form>
      </>}
    </section>
  );
}

const helpCategories = [
  {
    title: "Orders & Tracking",
    description: "Track orders and check order status",
    icon: "orders",
    link: "/account/orders",
  },
  {
    title: "Delivery & Address",
    description: "Manage your delivery addresses",
    icon: "location",
    link: "/account/addresses",
  },
  {
    title: "Payments & Refunds",
    description: "Payment and refund information",
    icon: "payment",
    link: "/account/about/refund",
  },
  {
    title: "Account & Profile",
    description: "Manage your ORGANIGO account",
    icon: "user",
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

function HelpIcon({ name, size = 24 }) {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": true,
  };

  const paths = {
    orders: (
      <>
        <path d="M3 7h18l-2 13H5L3 7Z" />
        <path d="M8 7a4 4 0 0 1 8 0" />
        <path d="M9 12h6" />
      </>
    ),
    location: (
      <>
        <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" />
        <circle cx="12" cy="10" r="2.5" />
      </>
    ),
    payment: (
      <>
        <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
        <path d="M2.5 10h19" />
        <path d="M7 15h4" />
      </>
    ),
    user: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21a8 8 0 0 1 16 0" />
      </>
    ),
    search: (
      <>
        <circle cx="10.8" cy="10.8" r="7" />
        <path d="m16 16 4.5 4.5" />
      </>
    ),
    message: (
      <>
        <path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5H5l-2 2v-6a8.5 8.5 0 1 1 18-4.5Z" />
        <path d="M8 11h.01M12 11h.01M16 11h.01" />
      </>
    ),
    arrow: <path d="m9 18 6-6-6-6" />,
    back: <path d="m15 18-6-6 6-6" />,
    close: <path d="m18 6-12 12M6 6l12 12" />,
    plus: <path d="M12 5v14M5 12h14" />,
    minus: <path d="M5 12h14" />,
    check: <path d="m5 12 4 4L19 6" />,
  };

  return <svg {...common}>{paths[name]}</svg>;
}

function HelpSupport() {
  const brand = useBrand();

  const [search, setSearch] = useState("");
  const [openFaq, setOpenFaq] = useState(null);

  const filteredFaqs = faqs.filter((faq) =>
    `${faq.question} ${faq.answer}`
      .toLowerCase()
      .includes(search.trim().toLowerCase())
  );

  return (
    <div className="help-page">
      <header className="help-header">

        <div>
          <span className="help-header-label">CUSTOMER CARE</span>
          <h1>Help & Support</h1>
        </div>
      </header>

      <main className="help-container">
        <BrandContacts />
        <section className="help-hero">
          <div className="help-hero-content">
            <span className="help-eyebrow">
              {brand.name} CUSTOMER SUPPORT
            </span>

            <h2>
              How can we <span>help you?</span>
            </h2>

            <p>
              Find answers, manage your orders and get information about your
              {brand.name} shopping experience.
            </p>

            <div className="help-search">
              <HelpIcon name="search" size={21} />

              <input
                type="search"
                placeholder="Search questions, orders, delivery..."
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setOpenFaq(null);
                }}
                aria-label="Search frequently asked questions"
              />

              {search && (
                <button
                  type="button"
                  className="help-search-clear"
                  onClick={() => {
                    setSearch("");
                    setOpenFaq(null);
                  }}
                  aria-label="Clear search"
                >
                  <HelpIcon name="close" size={17} />
                </button>
              )}
            </div>

            <div className="help-hero-note">
              <span className="help-online-dot" />
              Here to make your shopping experience easier
            </div>
          </div>

          <div className="help-hero-visual" aria-hidden="true">
            <div className="help-visual-circle">
              <HelpIcon name="message" size={57} />
            </div>
            <span className="help-visual-badge">
              <HelpIcon name="check" size={17} />
            </span>
          </div>
        </section>

        <SupportChat />

        <section className="help-section">
          <div className="help-section-heading">
            <div>
              <span className="help-section-label">QUICK ASSISTANCE</span>
              <h2>What do you need help with?</h2>
              <p>Choose a category to find relevant information.</p>
            </div>
          </div>

          <div className="help-category-grid">
            {helpCategories.map((category) => (
              <Link
                to={category.link}
                className="help-category-card"
                key={category.title}
              >
                <span className={`help-category-icon help-icon-${category.icon}`}>
                  <HelpIcon name={category.icon} size={24} />
                </span>

                <span className="help-category-content">
                  <strong>{category.title}</strong>
                  <small>{category.description}</small>
                </span>

                <span className="help-category-arrow">
                  <HelpIcon name="arrow" size={19} />
                </span>
              </Link>
            ))}
          </div>
        </section>

        <section className="help-section help-faq-section">
          <div className="help-section-heading">
            <div>
              <span className="help-section-label">HELP CENTRE</span>
              <h2>Frequently Asked Questions</h2>
              <p>Quick answers to common questions.</p>
            </div>

            <span className="help-faq-count">
              {filteredFaqs.length} ARTICLES
            </span>
          </div>

          <div className="help-faq-list">
            {filteredFaqs.length > 0 ? (
              filteredFaqs.map((faq, index) => (
                <div
                  className={`help-faq-item ${
                    openFaq === index ? "is-open" : ""
                  }`}
                  key={faq.question}
                >
                  <button
                    type="button"
                    className="help-faq-question"
                    aria-expanded={openFaq === index}
                    onClick={() =>
                      setOpenFaq(openFaq === index ? null : index)
                    }
                  >
                    <span>{faq.question.replaceAll("ORGANIGO",()=>brand.name)}</span>

                    <span className="help-faq-arrow">
                      <HelpIcon
                        name={openFaq === index ? "minus" : "plus"}
                        size={19}
                      />
                    </span>
                  </button>

                  {openFaq === index && (
                    <div className="help-faq-answer">
                      {faq.answer.replaceAll("ORGANIGO",()=>brand.name)}
                    </div>
                  )}
                </div>
              ))
            ) : (
              <div className="help-no-results">
                <span className="help-no-results-icon">
                  <HelpIcon name="search" size={27} />
                </span>
                <strong>No matching questions found</strong>
                <p>Try another keyword or a different search.</p>
                <button type="button" onClick={() => setSearch("")}>
                  Clear search
                </button>
              </div>
            )}
          </div>
        </section>

        <section className="help-policy-card">
          <span className="help-policy-icon">
            <HelpIcon name="payment" size={25} />
          </span>

          <div className="help-policy-content">
            <h3>Need information about refunds?</h3>
            <p>Read our cancellation and refund policy.</p>
          </div>

          <Link to="/account/about/refund">
            View Policy
            <HelpIcon name="arrow" size={17} />
          </Link>
        </section>

        <section className="help-contact-card">
          <div className="help-contact-icon">
            <HelpIcon name="message" size={27} />
          </div>

          <div className="help-contact-content">
            <span className="help-section-label">WE ARE HERE TO HELP</span>
            <h2>Still need help?</h2>

            <p>
              Our official customer support contact details will be published
              here soon. For order-related assistance, keep your Order ID ready.
            </p>

            <span className="help-contact-status">
              <span className="help-status-dot" />
              Official support channel coming soon
            </span>
          </div>
        </section>

        <footer className="help-footer">
          <strong>{brand.name}</strong>
          <p>Freshness <span>•</span> Trust <span>•</span> Convenience</p>
          <small>
            © {new Date().getFullYear()} {brand.name}. All Rights Reserved.
          </small>
        </footer>
      </main>
    </div>
  );
}

export default HelpSupport;
