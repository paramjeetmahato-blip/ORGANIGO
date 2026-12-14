import { useEffect, useState, useCallback, useMemo } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import API_BASE_URL from "../services/api";
import { useCart } from "../context/CartContext";
import Footer from "../components/Footer";

import "../styles/Home.css";

const API_URL = `${API_BASE_URL}/api`;

/* =========================================
   CATEGORY CONFIGURATION
========================================= */

const DEFAULT_IMAGE =
  "https://images.unsplash.com/photo-1542838132-92c53300491e?w=600&q=85";

const CATEGORY_IMAGES = {
  Fruits:
    "https://images.unsplash.com/photo-1610832958506-aa56368176cf?w=400&q=85",

  Vegetables:
    "https://images.unsplash.com/photo-1540420773420-3366772f4999?w=400&q=85",

  Juice:
    "https://images.unsplash.com/photo-1600271886742-f049cd451bba?w=400&q=85",

  Dairy:
    "https://images.unsplash.com/photo-1563636619-e9143da7973b?w=400&q=85",

  Bakery:
    "https://images.unsplash.com/photo-1509440159596-0249088772ff?w=400&q=85",

  Snacks:
    "https://images.unsplash.com/photo-1621939514649-280e2aa2f7c1?w=400&q=85",

  Beverages:
    "https://images.unsplash.com/photo-1544145945-f90425340c7e?w=400&q=85",

  Grocery: DEFAULT_IMAGE,
};

const SERVICES = [
  {
    name: "Grocery",
    detail: "Fruits, vegetables & daily essentials",
    icon: <><path d="M5 10h22l-3 16H8z" fill="#afe4a8"/><path d="M10 11V9a6 6 0 0 1 12 0v2M12 16v5m8-5v5"/></>,
  },
  {
    name: "Fresh Cut",
    detail: "Pre-cut fruits & vegetables",
    icon: <><path d="M4 26h24M6 21 20 7l5 5-8 8q-6 5-11 1Z" fill="#ffcd91"/><path d="m20 7 4-4 5 5-4 4M8 13C4 13 3 9 3 6q7 0 7 6"/></>,
  },
  {
    name: "Salads & Juices",
    detail: "Fresh salads & fruit juices",
    icon: <><path d="M17 10h12l-2 17h-7Z" fill="#ffd18b"/><path d="m23 14 2-10 4-1M3 17h16q-1 10-8 10T3 17Z" fill="#bde69d"/><path d="M6 17q-3-5 1-7l4 4q1-5 5-4v7"/></>,
  },
  {
    name: "School Tiffin",
    detail: "Lunch boxes for school days",
    icon: <><rect x="4" y="8" width="24" height="20" rx="5" fill="#bae5db"/><path d="M11 8V5q0-2 2-2h6q2 0 2 2v3M4 17h24"/><rect x="13" y="14" width="6" height="6" rx="2" fill="white"/></>,
  },
];

function serviceFor(category) {
  const key = category.toLowerCase().replace(/[-_]+/g, " ");
  if (/\btiffins?\b/.test(key)) return "School Tiffin";
  if (/\b(fresh cut|pre cut|cut fruits?|cut vegetables?)\b/.test(key)) return "Fresh Cut";
  if (/\b(salads?|juices?)\b/.test(key)) return "Salads & Juices";
  return "Grocery";
}

const CATEGORY_ORDER = [
  "Fruits",
  "Vegetables",
  "Dairy",
  "Juice",
  "Bakery",
  "Snacks",
  "Beverages",
  "Grocery",
];

/* =========================================
   NORMALIZE CATEGORY NAMES
========================================= */

function normalizeCategory(value) {
  const category = String(value || "").trim().toLowerCase();

  const aliases = {
    fruit: "Fruits",
    fruits: "Fruits",
    vegetable: "Vegetables",
    vegetables: "Vegetables",
    veg: "Vegetables",
    milk: "Dairy",
    dairy: "Dairy",
    "milk/dairy": "Dairy",
    "milk & dairy": "Dairy",
    juice: "Juice",
    juices: "Juice",
    bakery: "Bakery",
    bread: "Bakery",
    snacks: "Snacks",
    snack: "Snacks",
    beverage: "Beverages",
    beverages: "Beverages",
    grocery: "Grocery",
    groceries: "Grocery",
    all: "All",
  };

  return (
    aliases[category] ||
    category.replace(/\b\w/g, (letter) => letter.toUpperCase()) ||
    "Grocery"
  );
}

/* =========================================
   PROFESSIONAL SVG ICONS
========================================= */

function Icon({ name, size = 24 }) {
  const icons = {
    cart: (
      <>
        <path d="M3 3h2l3 12h11l3-9H6" />
        <circle cx="9" cy="20" r="1.5" />
        <circle cx="19" cy="20" r="1.5" />
      </>
    ),

    leaf: (
      <>
        <path d="M20 4C10 4 4 9 4 16a5 5 0 0 0 5 5c7 0 11-7 11-17Z" />
        <path d="M4 21 15 10" />
      </>
    ),

    truck: (
      <>
        <path d="M2 5h13v13H2z" />
        <path d="M15 9h4l3 4v5h-7" />
        <circle cx="6" cy="19" r="2" fill="white" />
        <circle cx="18" cy="19" r="2" fill="white" />
      </>
    ),

    shield: (
      <>
        <path d="M12 2 3 6v6c0 5 4 9 9 11 5-2 9-6 9-11V6Z" />
        <path d="m8 12 3 3 5-6" />
      </>
    ),

    heart: (
      <path d="M12 21 3.5 12.5C-2 6 7 0 12 7c5-7 14-1 8.5 5.5Z" />
    ),

    arrow: (
      <>
        <path d="M4 12h16" />
        <path d="m14 6 6 6-6 6" />
      </>
    ),

    image: (
      <>
        <rect x="3" y="3" width="18" height="18" rx="3" />
        <circle cx="8" cy="8" r="2" />
        <path d="m3 17 6-6 5 5 3-3 4 4" />
      </>
    ),

    alert: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v6" />
        <path d="M12 17h.01" />
      </>
    ),

    search: (
      <>
        <circle cx="10" cy="10" r="6" />
        <path d="m15 15 6 6" />
      </>
    ),
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {icons[name]}
    </svg>
  );
}

/* =========================================
   SAFE PRODUCT IMAGE
========================================= */

function SafeImage({ src, alt, className, lazy = true }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div className={`product-placeholder ${className || ""}`}>
        <Icon name="image" size={38} />
      </div>
    );
  }

  return (
    <img
      className={className}
      src={src}
      alt={alt}
      loading={lazy ? "lazy" : "eager"}
      decoding="async"
      onError={() => setFailed(true)}
    />
  );
}

/* =========================================
   PRICE HELPERS
========================================= */

function getDiscount(product) {
  const price = Number(product.price);
  const oldPrice = Number(product.oldPrice);

  if (oldPrice <= 0 || oldPrice <= price) {
    return 0;
  }

  return Math.round(((oldPrice - price) / oldPrice) * 100);
}

/* =========================================
   HOME COMPONENT
========================================= */

function Home() {
  const navigate = useNavigate();
  const storefront = useLocation().pathname === "/";

  const {
    cartItems,
    addToCart,
    increaseQuantity,
    decreaseQuantity,
    cartCount,
    cartTotal,
  } = useCart();

  const [service, setService] = useState("Grocery");
  const [products, setProducts] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeHeroIndex, setActiveHeroIndex] = useState(0);

  /* =========================================
     LOAD PRODUCTS
  ========================================= */

  const loadProducts = useCallback(async () => {
    try {
      setError("");

      const response = await fetch(`${API_URL}/products`);

      if (!response.ok) {
        throw new Error("Unable to load products.");
      }

      const data = await response.json();

      const productList = Array.isArray(data)
        ? data
        : data.products || data.data || [];

      if (!Array.isArray(productList)) {
        throw new Error("Invalid product response.");
      }

      const formattedProducts = productList.map((product) => ({
        ...product,

        id: String(product._id || product.id || product.name),

        category: normalizeCategory(product.category),

        quantity: product.quantity || product.unit || "1 Unit",

        oldPrice: product.originalPrice || product.oldPrice || 0,

        isSpecial: Boolean(product.isSpecial),

        isDemanding: Boolean(product.isDemanding),

        isOnOffer: Boolean(product.isOnOffer),
      }));

      setProducts(formattedProducts);
    } catch (err) {
      console.error("ORGANIGO Product Error:", err);

      setError(
        "We couldn't load fresh products right now. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  /* =========================================
     CATEGORY NAVIGATION
  ========================================= */

  const selectCategory = useCallback((category) => {
    const next = normalizeCategory(category);
    if (next !== "All" && next !== "Special Offers") setService(serviceFor(next));
    setSelectedCategory(next);
    setSearchQuery("");

    requestAnimationFrame(() => {
      document
        .getElementById("shop-products")
        ?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
    });
  }, []);

  /* =========================================
     WEBSITE EVENTS
  ========================================= */

  useEffect(() => {
    loadProducts();

    const handleProductUpdate = () => {
      loadProducts();
    };

    const handleSearch = (event) => {
      setSearchQuery(String(event.detail || ""));
      setSelectedCategory("All");
    };

    const handleFooterCategory = (event) => {
      selectCategory(event.detail);
    };

    window.addEventListener(
      "organigoProductsUpdated",
      handleProductUpdate
    );

    window.addEventListener(
      "organigoSearch",
      handleSearch
    );

    window.addEventListener(
      "organigoCategorySelect",
      handleFooterCategory
    );

    return () => {
      window.removeEventListener(
        "organigoProductsUpdated",
        handleProductUpdate
      );

      window.removeEventListener(
        "organigoSearch",
        handleSearch
      );

      window.removeEventListener(
        "organigoCategorySelect",
        handleFooterCategory
      );
    };
  }, [loadProducts, selectCategory]);

  /* =========================================
     AVAILABLE PRODUCTS
  ========================================= */

  const catalog = useMemo(() => {
    if (!storefront || searchQuery.trim()) return products;
    return products.filter(product => serviceFor(product.category) === service);
  }, [products, service, storefront, searchQuery]);

  const availableProducts = useMemo(() => {
    return catalog.filter(
      (product) => Number(product.stock) > 0
    );
  }, [catalog]);

  /* =========================================
     DYNAMIC CATEGORIES
  ========================================= */

  const categories = useMemo(() => {
    const uniqueCategories = [
      ...new Set(catalog.map((product) => product.category)),
    ];

    const ordered = CATEGORY_ORDER.filter((category) =>
      uniqueCategories.includes(category)
    );

    const remaining = uniqueCategories.filter(
      (category) => !CATEGORY_ORDER.includes(category)
    );

    return [...ordered, ...remaining];
  }, [catalog]);

  /* =========================================
     SEARCH AND CATEGORY FILTER
  ========================================= */

  const filteredProducts = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return availableProducts.filter((product) => {
      const matchesSearch =
        !query ||
        String(product.name || "")
          .toLowerCase()
          .includes(query) ||
        String(product.category || "")
          .toLowerCase()
          .includes(query);

      const matchesCategory =
        selectedCategory === "All" ||
        (selectedCategory === "Special Offers"
          ? product.isOnOffer && getDiscount(product) > 0
          : product.category === selectedCategory);

      return matchesSearch && matchesCategory;
    });
  }, [availableProducts, selectedCategory, searchQuery]);

  /* =========================================
     SPECIAL OFFERS
  ========================================= */

  const offerProducts = useMemo(() => {
    return availableProducts.filter(
      (product) =>
        product.isOnOffer && getDiscount(product) > 0
    );
  }, [availableProducts]);

  /* =========================================
     LATEST PRODUCTS
  ========================================= */

  const latestProducts = useMemo(() => {
    return [...availableProducts]
      .sort(
        (a, b) =>
          new Date(b.createdAt || 0).getTime() -
          new Date(a.createdAt || 0).getTime()
      )
      .slice(0, 5);
  }, [availableProducts]);

  /* =========================================
     HERO SLIDES
  ========================================= */

  const heroSlides = useMemo(() => {
    const slides = offerProducts.map((product) => ({
      product,
      type: "offer",
    }));

    latestProducts.forEach((product) => {
      if (
        !slides.some(
          (slide) => slide.product.id === product.id
        )
      ) {
        slides.push({
          product,
          type: "latest",
        });
      }
    });

    return slides.slice(0, 6);
  }, [offerProducts, latestProducts]);

  useEffect(() => {
    setActiveHeroIndex(0);

    if (heroSlides.length <= 1) return;

    const interval = setInterval(() => {
      setActiveHeroIndex(
        (previous) => (previous + 1) % heroSlides.length
      );
    }, 5000);

    return () => clearInterval(interval);
  }, [heroSlides]);

  const activeHero = heroSlides[activeHeroIndex];

  /* =========================================
     CART QUANTITY
  ========================================= */

  const cartQuantities = useMemo(() => {
    return new Map(
      cartItems.map((item) => [
        String(item.id),
        Number(item.quantity),
      ])
    );
  }, [cartItems]);

  /* =========================================
     PRODUCT DETAILS
  ========================================= */

  const openProductDetails = (product) => {
    navigate(`/product/${product.id}`, {
      state: { product },
    });
  };

  /* =========================================
     PRODUCT CARD
  ========================================= */

  const renderProductCard = (product) => {
    const quantity = cartQuantities.get(product.id) || 0;
    const discount = getDiscount(product);
    const stock = Number(product.stock);

    return (
      <article
        className="organigo-product-card"
        key={product.id}
      >
        <div
          className="product-image-box"
          onClick={() => openProductDetails(product)}
        >
          <SafeImage
            src={product.image}
            alt={product.name}
          />

          {discount > 0 && (
            <span className="fresh-tag">
              {discount}% OFF
            </span>
          )}
        </div>

        <div className="product-details">
          <span className="product-category">
            {product.category}
          </span>

          <h3>
            <Link
              to={`/product/${product.id}`}
              state={{ product }}
            >
              {product.name}
            </Link>
          </h3>

          <p className="product-unit">
            {product.quantity}
          </p>

          <div className="product-bottom">
            <div className="product-price">
              <strong>₹{product.price}</strong>

              {discount > 0 && (
                <del>₹{product.oldPrice}</del>
              )}
            </div>

            {quantity === 0 ? (
              <button
                type="button"
                className="product-add-button"
                onClick={() => addToCart(product)}
                aria-label={`Add ${product.name} to cart`}
              >
                ADD <span>+</span>
              </button>
            ) : (
              <div className="product-quantity-control">
                <button
                  type="button"
                  aria-label={`Remove one ${product.name}`}
                  onClick={() =>
                    decreaseQuantity(product.id)
                  }
                >
                  −
                </button>

                <span>{quantity}</span>

                <button
                  type="button"
                  disabled={quantity >= stock}
                  aria-label={`Add one ${product.name}`}
                  onClick={() =>
                    increaseQuantity(product.id)
                  }
                >
                  +
                </button>
              </div>
            )}
          </div>
        </div>
      </article>
    );
  };

  /* =========================================
     REUSABLE PRODUCT SECTION
  ========================================= */

  const renderProductSection = (
    title,
    productList,
    category
  ) => {
    if (!productList.length) return null;

    return (
      <section
        className="organigo-products-section"
        key={title}
      >
        <div className="section-heading">
          <div>
            <h2>{title}</h2>
          </div>

          <button
            type="button"
            className="section-view-all"
            onClick={() => selectCategory(category)}
          >
            View All
            <Icon name="arrow" size={16} />
          </button>
        </div>

        <div className="organigo-product-grid">
          {productList
            .slice(0, 6)
            .map(renderProductCard)}
        </div>
      </section>
    );
  };

  const isBrowsing =
    selectedCategory === "All" &&
    !searchQuery.trim();

  /* =========================================
     MAIN WEBSITE
  ========================================= */

  return (
    <>
      <main className="organigo-home">

        {storefront && (
          <nav className="home-services" aria-label="Shop by service">
            {SERVICES.map(({ name, detail, icon }) => (
              <button key={name} type="button"
                aria-pressed={!searchQuery.trim() && service === name}
                onClick={() => {
                  setService(name);
                  setSearchQuery("");
                  setSelectedCategory("All");
                }}>
                <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.8"
                  strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icon}</svg>
                <span>{name}<small>{detail}</small></span>
              </button>
            ))}
          </nav>
        )}

        {/* HERO BANNER */}

        {(!storefront || (isBrowsing && service === "Grocery")) && (
        <section className="organigo-hero">
          <div className="hero-content">
            <span className="hero-tag">
              <Icon name="leaf" size={15} />

              {activeHero?.type === "offer"
                ? "SPECIAL OFFER"
                : activeHero
                ? "FRESH ARRIVAL"
                : "FRESHNESS YOU CAN TRUST"}
            </span>

            {activeHero ? (
              <>
                <h1>
                  {activeHero.type === "offer"
                    ? "Fresh Deals."
                    : "Fresh Arrival."}

                  <br />

                  <span>
                    {activeHero.product.name}
                  </span>
                </h1>

                <p>
                  {activeHero.product.description ||
                    "Fresh quality products delivered to your doorstep."}
                </p>

                <div className="hero-product-price">
                  <strong>
                    ₹{activeHero.product.price}
                  </strong>

                  {getDiscount(activeHero.product) > 0 && (
                    <del>
                      ₹{activeHero.product.oldPrice}
                    </del>
                  )}
                </div>

                <button
                  className="hero-button"
                  onClick={() =>
                    openProductDetails(activeHero.product)
                  }
                >
                  Shop Now
                  <Icon name="arrow" size={18} />
                </button>
              </>
            ) : (
              <>
                <h1>
                  Eat Healthy.
                  <br />
                  <span>Live Fresh.</span>
                </h1>

                <p>
                  Fresh fruits, vegetables and everyday
                  essentials delivered to your doorstep.
                </p>

                <button
                  className="hero-button"
                  onClick={() => selectCategory("All")}
                >
                  Explore Products
                  <Icon name="arrow" size={18} />
                </button>
              </>
            )}

            {heroSlides.length > 1 && (
              <div className="hero-slider-dots">
                {heroSlides.map((slide, index) => (
                  <button
                    key={slide.product.id}
                    className={
                      activeHeroIndex === index
                        ? "active"
                        : ""
                    }
                    onClick={() =>
                      setActiveHeroIndex(index)
                    }
                    aria-label={`Show ${slide.product.name}`}
                    aria-pressed={
                      activeHeroIndex === index
                    }
                  />
                ))}
              </div>
            )}
          </div>

          <div className="hero-visual">
            <SafeImage
              className="hero-real-image"
              src={
                activeHero?.product.image ||
                DEFAULT_IMAGE
              }
              alt={
                activeHero?.product.name ||
                "Fresh groceries"
              }
              lazy={false}
            />

            <div className="hero-fresh-badge">
              <strong>
                {activeHero?.type === "offer"
                  ? `${getDiscount(activeHero.product)}%`
                  : activeHero
                  ? "NEW"
                  : "FRESH"}
              </strong>

              <span>
                {activeHero?.type === "offer"
                  ? "OFF"
                  : activeHero
                  ? "ARRIVAL"
                  : "PICKS"}
              </span>
            </div>
          </div>
        </section>

        )}

        {/* CATEGORY SECTION */}

        {categories.length > 0 && (!storefront || (!searchQuery.trim() && availableProducts.length > 0)) && (
          <section className="organigo-categories">
            <div className="section-heading">
              <div>
                <span className="section-label">
                  EXPLORE OUR STORE
                </span>

                <h2>Shop by Category</h2>
              </div>
            </div>

            <div className="category-list">
              {["All", ...categories].map((category) => (
                <button
                  key={category}
                  type="button"
                  className={`category-item ${
                    selectedCategory === category
                      ? "active"
                      : ""
                  }`}
                  onClick={() =>
                    selectCategory(category)
                  }
                  aria-pressed={
                    selectedCategory === category
                  }
                >
                  <div className="category-image">
                    <SafeImage
                      src={
                        CATEGORY_IMAGES[category] ||
                        DEFAULT_IMAGE
                      }
                      alt={category}
                    />
                  </div>

                  <strong>{category}</strong>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* PRODUCT AREA */}

        <div
          id="shop-products"
          className="organigo-shopping-area"
        >
          {loading ? (
            <section className="organigo-products-section">
              <div className="section-heading">
                <h2>Loading Fresh Products</h2>
              </div>

              <div
                className="organigo-product-grid"
                aria-busy="true"
              >
                {Array.from({ length: 6 }).map(
                  (_, index) => (
                    <div
                      className="organigo-skeleton-card"
                      key={index}
                    >
                      <div className="skeleton-image" />
                      <div className="skeleton-line" />
                      <div className="skeleton-line short" />
                      <div className="skeleton-button" />
                    </div>
                  )
                )}
              </div>
            </section>
          ) : error ? (
            <section className="organigo-empty-state">
              <Icon name="alert" size={45} />

              <h3>Unable to Load Products</h3>

              <p>{error}</p>

              <button
                onClick={() => {
                  setLoading(true);
                  loadProducts();
                }}
              >
                Try Again
              </button>
            </section>
          ) : storefront && isBrowsing && service !== "Grocery" && !availableProducts.length ? (
            <section className="organigo-empty-state" role="status">
              <h3>{service}</h3>
              <p>No items are available in this service right now.</p>
              <button type="button" onClick={() => setService("Grocery")}>Shop groceries</button>
            </section>
          ) : isBrowsing && availableProducts.length > 0 ? (
            <>
              {/* CATEGORY WISE PRODUCTS */}

              {categories.map((category) =>
                renderProductSection(
                  category === "Fruits"
                    ? "Fresh Fruits"
                    : category === "Vegetables"
                    ? "Fresh Vegetables"
                    : category,

                  availableProducts.filter(
                    (product) =>
                      product.category === category
                  ),

                  category
                )
              )}

              {/* SPECIAL OFFERS */}

              {renderProductSection(
                "Special Offers",
                offerProducts,
                "Special Offers"
              )}
            </>
          ) : (
            <section className="organigo-products-section">
              <div className="section-heading">
                <div>
                  <span className="section-label">
                    FRESH PICKS FOR YOU
                  </span>

                  <h2>
                    {searchQuery.trim()
                      ? `Search results for "${searchQuery}"`
                      : selectedCategory === "All"
                      ? "Our Fresh Products"
                      : selectedCategory}
                  </h2>
                </div>

                <span className="product-count">
                  {filteredProducts.length} Products
                </span>
              </div>

              {filteredProducts.length > 0 ? (
                <div className="organigo-product-grid">
                  {filteredProducts.map(
                    renderProductCard
                  )}
                </div>
              ) : (
                <div className="organigo-empty-state">
                  <Icon name="search" size={42} />

                  <h3>No Products Found</h3>

                  <p>
                    {searchQuery.trim()
                      ? "Try searching for another product."
                      : "Fresh products are currently unavailable."}
                  </p>

                  <button
                    onClick={() =>
                      selectCategory("All")
                    }
                  >
                    View All Products
                  </button>
                </div>
              )}
            </section>
          )}
        </div>

        {/* ORGANIGO BENEFITS */}

        <section className="organigo-benefits">
          {[
            {
              icon: "leaf",
              type: "fresh",
              title: "Fresh Products",
              text: "Quality you deserve",
            },
            {
              icon: "truck",
              type: "delivery",
              title: "Doorstep Delivery",
              text: "Convenient shopping",
            },
            {
              icon: "heart",
              type: "healthy",
              title: "Healthy Choices",
              text: "Eat better every day",
            },
            {
              icon: "shield",
              type: "quality",
              title: "Quality First",
              text: "Freshness matters",
            },
          ].map((benefit) => (
            <div
              className="benefit-card"
              key={benefit.title}
            >
              <span
                className={`benefit-icon benefit-icon--${benefit.type}`}
              >
                <Icon
                  name={benefit.icon}
                  size={30}
                />
              </span>

              <div className="benefit-text">
                <h4>{benefit.title}</h4>
                <p>{benefit.text}</p>
              </div>
            </div>
          ))}
        </section>
      </main>

      {/* MOBILE FLOATING CART */}

      {storefront && cartCount > 0 && (
        <Link to="/cart" className="organigo-floating-cart">
          <span className="floating-cart-info">
            <span className="floating-cart-icon" aria-hidden="true">
              <Icon name="cart" size={22} />
            </span>
            <span>
              <strong>₹{Number(cartTotal).toLocaleString("en-IN", { maximumFractionDigits: 2 })}</strong>
              <span className="floating-cart-count">
                {cartCount} {cartCount === 1 ? "item" : "items"}
              </span>
            </span>
          </span>
          <span className="floating-cart-button">
            View cart
            <Icon name="arrow" size={18} />
          </span>
        </Link>
      )}

      <Footer />
    </>
  );
}

export default Home;