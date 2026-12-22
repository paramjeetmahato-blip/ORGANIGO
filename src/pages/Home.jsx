import { photoChoices } from "../utils/prepPhotos.mjs";
import { packLabel } from "../utils/packLabel.mjs";
import DepartmentPhoto from "../components/DepartmentPhoto";
import { browseOnly } from "../utils/deliveryZones";
import { readLocation } from "../utils/customerLocation";
import { department, isShop, modes, modeFor, partnerStores } from "../utils/entry.mjs";
import {useBrand} from "../branding/brand";
import CatalogGuide from "../components/CatalogGuide";
import { imageCandidates } from "../utils/optimizedImage.mjs";
import "../styles/customer/ImagePerformance.css";
import { readCategories, rememberCategories } from "../services/categoryCache";
import { fetchPublicProducts } from "../services/productApi";
import { useEffectEvent, useEffect, useState, useCallback, useMemo } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import API_BASE_URL from "../services/api";
import { useCart } from "../context/CartContext";
import { serviceFor, shelfFor, catalogEvent, catalogKey } from "../utils/storeCatalog";
import Footer from "../components/Footer";

import "../styles/customer/Home.css";
import "../styles/customer/CategoriesDesktop.css";
import "../styles/customer/CategoriesMobile.css";
import "../styles/customer/Storefront.mobile.css";
import "../styles/customer/Storefront.desktop.css";
import "../styles/customer/Catalog.css";
import "../styles/customer/CategoryMenu.css";
import "../styles/customer/Shop.css";
import "../styles/customer/DepartmentStore.css";

const API_URL = `${API_BASE_URL}/api`;

/* =========================================
   CATEGORY CONFIGURATION
========================================= */

const DEFAULT_IMAGE =
  "https://images.unsplash.com/photo-1609126986933-e3c84f19d49c?w=600&q=85";

const PRODUCE = "Fruits & Vegetables";
const tileNames = [
  PRODUCE, "Atta, Rice & Dal", "Oil & Masala", "Dairy",
  "Eggs", "Bakery", "Sauces & Spreads", "Instant Food",
  "Snacks", "Beverages", "Personal Care", "Household Essentials",
  "Pooja Essentials", "Baby Care", "Stationery", "All"
];

function CatalogPhoto({ category, photos = [] }) {
  const position = tileNames.indexOf(category);
  if (position < 0 || /^https?:|^data:/.test(photos[0])) {
    return <SafeImage preset="thumbnail" src={photos[0]} extras={photos.slice(1)} alt="" />;
  }
  return <span aria-hidden="true" className="catalog-photo" style={{
    backgroundPosition: ((position % 4) * 100 / 3) + "% " + (Math.floor(position / 4) * 100 / 3) + "%"
  }} />;
}

const CATEGORY_IMAGES = {
  [PRODUCE]: "/categories/fruits.webp",
  "Fruits": "/categories/fruits.webp",
  "Fresh Fruits": "/categories/fruits.webp",
  "Vegetables": "/categories/vegetables.webp",
  "Fresh Vegetables": "/categories/vegetables.webp",
  "Dairy": "/categories/dairy.webp",
  "Milk & Dairy": "/categories/dairy.webp",
  "Juice": "/categories/salads-juices.webp",
  "Bakery": "/categories/bakery.webp",
  "Snacks": "/categories/snacks.webp",
  "Beverages": "/categories/beverages.webp",
  "Grocery": "/categories/staples.webp",
  "All": "/categories/staples.webp",
  "Atta, Rice & Dal": "/categories/staples.webp",
  "Atta Rice & Dal": "/categories/staples.webp",
  "Oil & Masala": "/categories/spices.webp",
  "Oil & Spices": "/categories/spices.webp",
  "Personal Care": "/categories/personal-care.webp",
  "Household": "/categories/household.webp",
  "Household Essentials": "/categories/household.webp",
  "Cleaning Supplies": "/categories/household.webp",
  "Pooja Essentials": "/categories/pooja.webp",
  "Baby Care": "/categories/baby-care.webp",
  "Stationery": "/categories/stationery.webp",
  "Fresh Cut": "/categories/fresh-cut.webp",
  "Salads & Juices": "/categories/salads-juices.webp",
  "School Tiffin": "/categories/school-tiffin.webp"
};

const SERVICES = [
  {
    name: "Grocery",
    detail: "Fruits, vegetables & daily essentials",
    icon: <><path d="M5 10h22l-3 16H8z" fill="#afe4a8"/><path d="M10 11V9a6 6 0 0 1 12 0v2M12 16v5m8-5v5"/></>,
  },
  {
    name: "Fresh Cut & Salads",
    detail: "Pre-cut fruits, vegetables & salads",
    icon: <><path d="M4 26h24M6 21 20 7l5 5-8 8q-6 5-11 1Z" fill="#ffcd91"/><path d="m20 7 4-4 5 5-4 4M8 13C4 13 3 9 3 6q7 0 7 6"/></>,
  },
  {
    name: "Juices & Beverages",
    detail: "Juices, chai, coffee & shakes",
    icon: <><path d="M17 10h12l-2 17h-7Z" fill="#ffd18b"/><path d="m23 14 2-10 4-1M3 17h16q-1 10-8 10T3 17Z" fill="#bde69d"/><path d="M6 17q-3-5 1-7l4 4q1-5 5-4v7"/></>,
  },
  {
    name: "School Tiffin",
    detail: "Lunch boxes for school days",
    icon: <><rect x="4" y="8" width="24" height="20" rx="5" fill="#bae5db"/><path d="M11 8V5q0-2 2-2h6q2 0 2 2v3M4 17h24"/><rect x="13" y="14" width="6" height="6" rx="2" fill="white"/></>,
  },
];

const SERVICE_PHOTOS = {
  Grocery: "/services/grocery.jpg",
  "Fresh Cut & Salads": "/services/fresh-cut.jpg",
  "Juices & Beverages": "/services/salads-juices.jpg",
  "School Tiffin": "/services/school-tiffin.jpg",
};

const CATEGORY_ORDER = [
  "Fruits & Vegetables",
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
    "fruits & vegetables": "Fruits & Vegetables",
    "fruits and vegetables": "Fruits & Vegetables",
    "fruits-and-vegetables": "Fruits & Vegetables",
    "vegetables & fruits": PRODUCE,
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

function shopCategory(name) {
  const normalized = normalizeCategory(name);
  return ["Fruits","Vegetables","Fresh Fruits","Fresh Vegetables"].includes(normalized)
    ? PRODUCE : normalized;
}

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

const produceTiles = [
  "Berries", "Citrus Fruits", "Exotic Fruits", "Exotic Vegetables",
  "Fresh Fruits", "Fresh Vegetables", "Herbs", "Leafy Vegetables",
  "Organic Fruits", "Root Vegetables", "Seasonal Fruits", "Seasonal Vegetables",
  "All", "Onion, Potato & Tomato", "Grapes", "Cabbage"
];

const mealPhotos = [
  "Cut Produce","Cut Fruits","Cut Vegetables","Fruit Salad","Vegetable Salad",
  "Sprouts Salad","Protein Salad","Healthy Bowls","Curry Mix","Sabji Mix",
  "Soup Mix","Stir Fry Mix","Breakfast","Lunch Box","Sandwiches",
  "Rolls & Wraps","Healthy Snacks","Combo Meals","Packed Meals","Fresh Salads & Juices"
];
const drinkPhotos = [
  "Fresh Salads & Juices","Orange Juice","Mango Juice","Pineapple Juice","Watermelon Juice","Mixed Fruit Juice",
  "Milk Tea","Masala Tea","Ginger Tea","Green Tea","Lemon Tea","Black Tea",
  "Hot Coffee","Cold Coffee","Black Coffee","Mango Shake","Banana Shake","Chocolate Shake",
  "Strawberry Shake","Oreo Shake","Fruit Smoothies","Green Smoothies","Protein Smoothies","Cola",
  "Lemon Drinks","Orange Drinks","Soda","Chaas","Sattu Drink","Nimbu Pani",
  "Coconut Water","Mojito","Fruit Mocktails","Lemon Mint"
];

function CategoryPhoto({ item, products, allImage, produce, service }) {
  const drinks = service === "Juices & Beverages";
  const index = (drinks ? drinkPhotos : mealPhotos).indexOf(item.name);
  if (service && service !== "Grocery" && index >= 0 && (!item.image || item.image.includes("/categories/"))) {
    const size = drinks ? 6 : 5;
    return <span aria-hidden="true" className={"menu-photo " + (drinks ? "drink-photo" : "meal-photo")}
      style={{backgroundPosition: (index % size)*100/(size-1)+"% "+ Math.floor(index/size)*100/(size-1)+"%"}} />;
  }
  const tile = produce ? produceTiles.indexOf(item.name) : -1;
  if (tile >= 0 && (!item.image || item.image.includes("/categories/"))) {
    return <span className="produce-photo" aria-hidden="true" style={{
      backgroundPosition: ((tile % 4) * 100 / 3) + "% " + (Math.floor(tile / 4) * 100 / 3) + "%"
    }} />;
  }
  const match = item._id && products.find(p =>
    String(p.subCategoryId?._id || p.subCategoryId) === String(item._id) && p.image
  );
  const photos = item._id
    ? [item.image, CATEGORY_IMAGES[normalizeCategory(item.name)], match?.image, ...(match?.images || [])]
    : allImage;
  return photos.some(Boolean) ? <SafeImage src={photos[0]} extras={photos.slice(1)} alt="" preset="thumbnail" /> :
    <div aria-hidden="true" style={{width:"100%",aspectRatio:"1",display:"grid",placeItems:"center",background:"#edf5ee",color:"#16823b",borderRadius:10,fontSize:20,fontWeight:700}}>
      {item.name.split(/\s+/).slice(0,2).map(word => word[0]).join("").toUpperCase()}
    </div>;
}

function SafeImage(props) {
  return <ImageWithFallback key={JSON.stringify([props.src, props.extras])} {...props} />;
}

function ImageWithFallback({
  preset = "card",
  extras,
  src,
  alt,
  className,
  lazy = true
}) {
  const [attempt, setAttempt] = useState(0);
  const current=imageCandidates(src,extras,preset)[attempt];
  const [loaded, setLoaded] = useState(false);

  if (!current) {
    return (
      <div
        className={`product-placeholder ${className || ""}`}
        role="img"
        aria-label={alt || "Photo unavailable"}
      >
        <Icon name="image" size={38} />
      </div>
    );
  }

  return (
    <img
      className={[
        className,
        "organigo-optimized-image",
        loaded ? "image-ready" : "image-pending"
      ].filter(Boolean).join(" ")}
      src={current}
      alt={alt || ""}
      loading={lazy ? "lazy" : "eager"}
      fetchPriority={lazy ? "auto" : "high"}
      decoding="async"
      referrerPolicy="no-referrer"
      onLoad={() => setLoaded(true)}
      onError={() => {setLoaded(false);setAttempt(i=>i+1)}}
    />
  );
}

/* =========================================
   PRICE HELPERS
========================================= */

function getDiscount(product) {
  const price = Number(product.price);
  const oldPrice = Number(product.oldPrice);

  if (!Number.isFinite(oldPrice) || !Number.isFinite(price) || oldPrice <= 0 || oldPrice <= price) {
    return 0;
  }

  return Math.round(((oldPrice - price) / oldPrice) * 100);
}

/* =========================================
   HOME COMPONENT
========================================= */

function Home() {
  const [photoIds, setPhotoIds] = useState({});
  const brand = useBrand();
  const navigate = useNavigate();
  const location = useLocation();
  const storefront = isShop(location.pathname);
  const params = new URLSearchParams(location.search);

  const {
    cartItems,
    addToCart,
    increaseQuantity,
    decreaseQuantity,
    cartCount,
    cartTotal,
  } = useCart();

  const [sort, setSort] = useState("");
  const [previewBrowse, setPreviewBrowse] = useState({
    service: "Grocery",
    category: "All",
    subcategory: ""
  });

  const requestedService = storefront
    ? params.get("service")
    : previewBrowse.service;

  const service = SERVICES.some(item =>
    item.name === requestedService
  ) ? requestedService : "Grocery";
  const [products, setProducts] = useState([]);
  const selectedCategory = storefront
    ? shopCategory(params.get("category") || "All")
    : previewBrowse.category;
  const selectedSubcategory = storefront
    ? params.get("subcategory") || ""
    : previewBrowse.subcategory;
  const [searchQuery, setSearchQuery] = useState(location.state?.accountQuery || "");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [paused, setPaused] = useState(false);
  const [activeHeroIndex, setActiveHeroIndex] = useState(0);

  /* =========================================
     LOAD PRODUCTS
  ========================================= */

  const [categoryInfo, setCategoryInfo] = useState(() => storefront ? readCategories(API_URL) : []);
  const [mobile,setMobile]=useState(()=>window.matchMedia("(max-width:760px)").matches);
  useEffect(()=>{
    const query=window.matchMedia("(max-width:760px)");
    const sync=()=>setMobile(query.matches);
    query.addEventListener("change",sync);
    return ()=>query.removeEventListener("change",sync);
  },[]);
  const [catalogVersion, setCatalogVersion] = useState(0);
  const loadProducts = useCallback(() => setCatalogVersion(value => value + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    if (storefront) {
      fetch(`${API_URL}/categories`, { signal: controller.signal, cache: "no-store" })
        .then(response => response.ok ? response.json() : null)
        .then(data => {
          if (!controller.signal.aborted && Array.isArray(data?.categories)) {
            const active = data.categories.filter(item => item.isActive !== false);
            setCategoryInfo(active);
            rememberCategories(API_URL, active);
          }
        })
        .catch(() => {}); // Keep the product-based category fallback when offline.
    }
    async function fetchProducts() {
      const productList = await fetchPublicProducts();

      const formattedProducts = productList.map((product) => ({
        ...product,
        image:product.image || (Array.isArray(product.images) ? product.images.find(Boolean) : ""),

        id: String(product._id || product.id || product.name),

        category: normalizeCategory(product.category),

        quantity: product.quantity || product.unit || "1 Unit",

        oldPrice: product.originalPrice || product.oldPrice || 0,

        isSpecial: Boolean(product.isSpecial),

        isDemanding: Boolean(product.isDemanding),

        isOnOffer: Boolean(product.isOnOffer),
      }));

      return formattedProducts;
    }

    fetchProducts().then(items => {
      if (controller.signal.aborted) return;
      setError("");
      setProducts(items);
    }).catch(err => {
      if (controller.signal.aborted) return;
      console.error("ORGANIGO Product Error:", err);
      setError("We couldn't load fresh products right now. Please try again.");
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });

    return () => controller.abort();
  }, [catalogVersion, storefront]);

  /* =========================================
     CATEGORY NAVIGATION
  ========================================= */

  const changeBrowse = useCallback((
    nextService,
    category = "All",
    subcategory = "",
    replaceHistory = false
  ) => {
    if (!storefront) {
      setPreviewBrowse({
        service: nextService,
        category,
        subcategory
      });
      return;
    }

    const next = new URLSearchParams(location.search);

    const current = department(location.pathname, next.get("mode"));
    if (replaceHistory || category === "All" || !current) next.delete("seller");
    const configured=categoryInfo.find(row=>!row.parentCategory && normalizeCategory(row.name)===category)?.department;
    const target=department("/",configured) || department("/",modeFor(category,nextService));
    const pathname = category === "All"
      ? current?.to || (nextService === "Grocery" ? "/shop" : target.to)
      : target.to;
    next.delete("mode");
    next.delete("shop");
    const values = [
      ["service", nextService === "Grocery" ? "" : nextService],
      ["category", category === "All" ? "" : category],
      ["subcategory", subcategory]
    ];

    for (const [key, value] of values) {
      if (value) next.set(key, value);
      else next.delete(key);
    }

    const search = next.toString();

    if (search !== location.search.slice(1)) {
      navigate({
        pathname,
        search: search ? "?" + search : ""
      }, { replace: replaceHistory });
    }
  }, [storefront, location.pathname, location.search, navigate, setPreviewBrowse, categoryInfo]);

  const selectCategory = (category, subcategory = "") => {
    const next = shopCategory(category);
    changeBrowse(
      next !== "All" && next !== "Special Offers"
        ? serviceFor(next)
        : service,
      next,
      subcategory
    );
    setSort("");
    window.dispatchEvent(new Event("organigoSearchReset"));
    setSearchQuery("");

    requestAnimationFrame(() => {
      document
        .getElementById("shop-categories")
        ?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
    });
  };
  const onFooterCategory = useEffectEvent(selectCategory);

  /* =========================================
     WEBSITE EVENTS
  ========================================= */

  useEffect(() => {
    const handleLocation = () => { setLoading(true); setProducts([]); loadProducts(); };
    const handleProductUpdate = () => loadProducts();
    const handleStorage = event => {
      if (event.key === catalogKey || event.key === "organigoSelectedLocation") loadProducts();
    };
    const refreshOnReturn = () => {
      if (document.visibilityState === "visible") loadProducts();
    };
    if (storefront) {
      window.addEventListener("storage", handleStorage);
      document.addEventListener("visibilitychange", refreshOnReturn);
      window.addEventListener("focus", refreshOnReturn);
      window.addEventListener("organigoSelectedAddressUpdated", handleProductUpdate);
      window.addEventListener("organigoDeliverySettingsUpdated", handleProductUpdate);
    window.addEventListener("organigoLocationUpdated", handleLocation);
    }

    const refreshTimer=storefront ? window.setInterval(refreshOnReturn,60000) : null;
    const handleSearch = (event) => {
      setSearchQuery(String(event.detail || ""));
      changeBrowse(service, "All", "", true);
    };

    const handleFooterCategory = (event) => {
      onFooterCategory(event.detail);
    };

    window.addEventListener(
      catalogEvent,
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
      window.clearInterval(refreshTimer);
      window.removeEventListener("storage", handleStorage);
      document.removeEventListener("visibilitychange", refreshOnReturn);
      window.removeEventListener("focus", refreshOnReturn);
      window.removeEventListener("organigoSelectedAddressUpdated", handleProductUpdate);
      window.removeEventListener("organigoDeliverySettingsUpdated", handleProductUpdate);
      window.removeEventListener("organigoLocationUpdated", handleLocation);
      window.removeEventListener(
        catalogEvent,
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
  }, [loadProducts, storefront, changeBrowse, service]);

  /* =========================================
     AVAILABLE PRODUCTS
  ========================================= */

  const published = useMemo(() => {
    const byId = new Map(categoryInfo.filter(item => !item.parentCategory).map(item => [String(item._id), item]));
    const children = new Map(categoryInfo.filter(item => item.parentCategory).map(item => [String(item._id), normalizeCategory(item.name)]));
    return products.filter(product => product.isActive !== false).map(product => {
      const category = byId.get(String(product.categoryId?._id || product.categoryId));
      const sourceCategory = normalizeCategory(category?.name || product.category);
      const child = children.get(String(product.subCategoryId?._id || product.subCategoryId));
      const group = sourceCategory === PRODUCE ? child : sourceCategory;
      const aisle = ["Fruits","Vegetables","Fresh Fruits","Fresh Vegetables"].includes(group)
        ? group.replace(/^Fresh /,"") : shopCategory(sourceCategory);
      return { ...product, aisle, category: shopCategory(sourceCategory),
        displayOrder:category?.sortOrder ?? 0, homepage:category?.homepage || "Both",
        shelfPhoto:category?.image, shelf:department("/",category?.department)?.name ||
          modeFor(sourceCategory,serviceFor(sourceCategory)) };
    });
  }, [products, categoryInfo]);

  const overview = storefront && selectedCategory === "All" && service === "Grocery" && !searchQuery.trim();
  const mode = (!overview && location.pathname === "/shop" ? null :
    department(location.pathname, params.get("mode")))?.name ||
    (overview ? "Fresh" : modeFor(selectedCategory, service));
  const seller = params.get("seller");
  const catalog = useMemo(() => {
    if (!storefront || searchQuery.trim()) return published;
    if (overview) return published.filter(p => p.shelf===mode &&
      (p.homepage==="Both" || p.homepage===(mobile?"Mobile":"Desktop")))
      .sort((a,b)=>a.displayOrder-b.displayOrder);
    return published.filter(product => product.shelf === mode && serviceFor(product.category) === service);
  }, [published, service, storefront, searchQuery, overview, mode, mobile]);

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
      ...new Set([...availableProducts.map(product => product.category), ...categoryInfo.filter(item => !item.parentCategory && item.isActive !== false && shelfFor(item.name,item.department) === mode).map(item => shopCategory(item.name)).filter(name => name !== "All" && serviceFor(name) === service)]),
    ];

    const ordered = CATEGORY_ORDER.filter((category) =>
      uniqueCategories.includes(category)
    );

    const remaining = uniqueCategories.filter(
      (category) => !CATEGORY_ORDER.includes(category)
    );

    const priority = new Map(categoryInfo.map((item, i) => [shopCategory(item.name), i]));
    return [...ordered, ...remaining].sort((a,b) => {
      if (a === PRODUCE) return -1;
      if (b === PRODUCE) return 1;
      return (priority.get(a) ?? Infinity) - (priority.get(b) ?? Infinity);
    });
  }, [availableProducts, categoryInfo, service, mode]);

  const productsByCategory = useMemo(() => {
    const groups = new Map();

    for (const product of availableProducts) {
      const category = product.category;

      if (!groups.has(category)) {
        groups.set(category, []);
      }

      groups.get(category).push(product);
    }

    return groups;
  }, [availableProducts]);

  const categoryPictures = useMemo(() => {
    const photos = new Map([["All", ["/services/grocery.jpg"]]]);
    for (const name of categories) {
      const root = categoryInfo.find(item => !item.parentCategory && normalizeCategory(item.name) === name);
      const sample = availableProducts.find(product => product.category === name && product.image);
      const custom = root?.image && !root.image.includes("/categories/") &&
        !categoryInfo.some(other => other !== root && !other.parentCategory && other.image === root.image);
      photos.set(name, [custom && root.image, CATEGORY_IMAGES[name], tileNames.includes(name) ? null : root?.image, !tileNames.includes(name) && sample?.image, "/services/grocery.jpg"].filter(Boolean));
    }
    return photos;
  }, [categories, categoryInfo, availableProducts]);

  /* =========================================
     SEARCH AND CATEGORY FILTER
  ========================================= */

  const serviceMenu = storefront && service !== "Grocery" && !searchQuery.trim();
  const browsingMenu = storefront && !searchQuery.trim() && (selectedCategory !== "All" || serviceMenu);
  const menuTitle = serviceMenu ? service : selectedCategory;
  const subcategories = useMemo(() => {
    const roots = categoryInfo.filter(item => !item.parentCategory && shelfFor(item.name,item.department) === mode && (serviceMenu && selectedCategory === "All" ? serviceFor(normalizeCategory(item.name)) === service : shopCategory(item.name) === selectedCategory));
    const ids = new Set(roots.map(root => String(root._id)));
    const stockedChildren = new Set(availableProducts.map(p=>String(p.subCategoryId?._id || p.subCategoryId)));
    const children = categoryInfo.filter(item => item.isActive !== false &&
      ids.has(String(item.parentCategory?._id || item.parentCategory)) && stockedChildren.has(String(item._id)));
    if (selectedCategory !== PRODUCE) return children;
    const groups = ["Fruits","Vegetables"].filter(name =>
      availableProducts.some(product => product.aisle === name)
    ).map(name => ({_id:"group-"+name,name,image:CATEGORY_IMAGES[name]}));
    return [...groups, ...children.filter(child => !groups.some(group => normalizeCategory(child.name) === "Fresh " + group.name))];
  }, [categoryInfo, selectedCategory, availableProducts, serviceMenu, service, mode]);

  const effectiveSubcategory = subcategories.some(
    item => String(item._id) === selectedSubcategory
  ) ? selectedSubcategory : "";

  const filteredProducts = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    const matches = availableProducts.filter((product) => {
      const matchesSearch =
        !query ||
        String(product.brand || "").toLowerCase().includes(query) ||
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

      const matchesSubcategory = effectiveSubcategory.startsWith("group-")
        ? product.aisle === effectiveSubcategory.slice(6)
        : !effectiveSubcategory || String(product.subCategoryId?._id || product.subCategoryId) === effectiveSubcategory;
      return (query || !seller || (product.isPartner && product.storeId === seller)) && matchesSearch && matchesCategory && matchesSubcategory;
    });

    if (sort === "new") return matches.sort((a,b)=>new Date(b.createdAt||0)-new Date(a.createdAt||0));
    if (sort === "low") return matches.sort((a, b) => a.price - b.price);
    if (sort === "high") return matches.sort((a, b) => b.price - a.price);
    if (sort === "discount") return matches.sort((a, b) => getDiscount(b) - getDiscount(a));
    return matches;
  }, [availableProducts, selectedCategory, effectiveSubcategory, searchQuery, sort, seller]);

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
    if (storefront) return [];

    return [...availableProducts]
      .sort(
        (a, b) =>
          new Date(b.createdAt || 0).getTime() -
          new Date(a.createdAt || 0).getTime()
      )
      .slice(0, 5);
  }, [availableProducts, storefront]);

  /* =========================================
     HERO SLIDES
  ========================================= */

  const heroSlides = useMemo(() => {
    if (storefront) return [];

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
  }, [offerProducts, latestProducts, storefront]);

  useEffect(() => {
    if (storefront || paused || heroSlides.length <= 1) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce), (max-width: 650px)").matches) return;

    const interval = setInterval(() => {
      setActiveHeroIndex(
        (previous) => (previous + 1) % heroSlides.length
      );
    }, 5000);

    return () => clearInterval(interval);
  }, [heroSlides, paused, storefront]);

  const slideIndex = activeHeroIndex < heroSlides.length ? activeHeroIndex : 0;
  const activeHero = heroSlides[slideIndex];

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

  const addFromCard = (button, product) => {
    const controls = button.closest(".product-bottom");
    addToCart(product);
    if (!storefront || cartCount || !controls) return;

    // Leave the new quantity controls above the cart when it first appears.
    requestAnimationFrame(() => {
      const bar = document.querySelector(".organigo-floating-cart");
      if (!bar?.offsetHeight || !controls.isConnected) return;
      const overlap = controls.getBoundingClientRect().bottom + 12 - bar.getBoundingClientRect().top;
      if (overlap > 0) window.scrollBy({ top: overlap, behavior: "instant" });
    });
  };

  const renderProductCard = (listing) => {
    const options = photoChoices(listing);
    const selected = options.find(option => option.id === photoIds[listing.id]) || options[0];
    const product = selected ? {...listing, image:selected.image, quantity:selected.unit, price:selected.price, oldPrice:0} : listing;
    const select = id => setPhotoIds(prev => ({...prev,[listing.id]:id}));
    const detailState = {product:listing, packId:selected?.id};
    const quantity = cartQuantities.get(product.id) || 0;
    const discount = getDiscount(product);
    const stock = Number(product.stock);

    return (
      <article
        className="organigo-product-card"
        key={product.id}
      >
        <Link
          className="product-image-box"
          onTouchStart={event=>{
            event.currentTarget.dataset.x = event.touches[0].clientX;
            event.currentTarget.dataset.y = event.touches[0].clientY;
          }}
          onTouchEnd={event=>{
            const el = event.currentTarget;
            const dx = event.changedTouches[0].clientX - Number(el.dataset.x);
            const dy = event.changedTouches[0].clientY - Number(el.dataset.y);
            if (options.length > 1 && Math.abs(dx)>40 && Math.abs(dx)>Math.abs(dy)) {
              el.dataset.swipe = Date.now();
              select(options[(options.indexOf(selected)+(dx<0?1:-1)+options.length)%options.length].id);
            }
          }}
          onClick={event=>{if(Date.now()-Number(event.currentTarget.dataset.swipe)<350)event.preventDefault()}}
          to={`/product/${product.id}`}
          state={detailState}
          aria-label={`View ${product.name}`}
        >
          <SafeImage
            src={product.image}
            extras={product.images}
            alt={product.name}
          />

          {discount > 0 && (
            <span className="fresh-tag">
              {discount}% OFF
            </span>
          )}
        </Link>

        <div className="product-details">
          {options.length>1 && <div className="prep-strip" style={{display:"flex",gap:4,overflowX:"auto",maxWidth:"100%",paddingBlock:3}}>
            {options.map(option=><button type="button" key={option.id}
              style={{flex:"0 0 36px",height:36,padding:2,borderRadius:9,background:"white",border:option===selected?"2px solid #16823b":"1px solid #dde6df"}}
              aria-label={option.unit} title={option.unit} aria-pressed={option===selected}
              onClick={()=>select(option.id)}><img loading="lazy" src={option.image} alt="" style={{width:"100%",height:"100%",objectFit:"contain"}}/></button>)}
          </div>}
          <span className="product-category">
            {product.category}
          </span>

          <h3>
            <Link
              to={`/product/${product.id}`}
              state={detailState}
            >
              {product.name}
            </Link>
          </h3>

          {typeof product.description === "string" && product.description.trim() && <p className="catalog-card-description">{product.description}</p>}
          {storefront && <span className="shop-stock" data-low={stock<=3}>{stock <= 3 ? `Only ${stock} left` : "In stock"}</span>}
          <p className="product-unit" style={product.quantity?.includes?.(" | ") ? {whiteSpace:"normal",height:"auto",display:"block",lineHeight:1.45} : undefined}>
            {packLabel(product.quantity)}
            {selected?.cuttingPaise > 0 && <small className="cut-note">
              Includes &#8377;{selected.cuttingPaise / 100} {selected.unit.startsWith("Peeled") ? "peeling" : "cutting"}
            </small>}
            {product.storeName && <small className="seller-label">{product.storeName}</small>}
          </p>

          <div className="product-bottom">
            <div className="product-price">
              <strong>₹{product.price}</strong>

              {discount > 0 && (
                <span className="shop-price-note">
                  <del>₹{product.oldPrice}</del>
                  {storefront && (
                    <span className="shop-saving">Save ₹{Number((product.oldPrice - product.price).toFixed(2))}</span>
                  )}
                </span>
              )}
            </div>

            {product.packs?.length ? (
              <Link className="product-add-button pack-link" to={`/product/${product.id}`} state={detailState}>
                Options
              </Link>
            ) : quantity === 0 ? (
              <button
                type="button"
                className="product-add-button"
                onClick={event => addFromCard(event.currentTarget, product)}
                aria-label={`Add ${product.name} to cart`}
              >
                Add <span aria-hidden="true">+</span>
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

        <div className="organigo-product-grid category-product-rail">
          {productList
            .slice(0, 6)
            .map(renderProductCard)}
        </div>
      </section>
    );
  };

  const sortControl = (
    <select className="shop-sort" aria-label="Sort products" value={sort}
      onChange={event => setSort(event.target.value)}>
      <option value="">Sort by</option>
      <option value="new">Newest first</option>
      <option value="low">Price: low to high</option>
      <option value="high">Price: high to low</option>
      <option value="discount">Top discounts</option>
    </select>
  );

  const chooseLocation = () => window.dispatchEvent(new Event("organigoChooseDelivery"));
  const partners = partnerStores(availableProducts);
  const modeLink = department("/", mode).to;
  const shelves = new Map();
  const groups = new Map();
  if (overview) for (const product of filteredProducts) {
    const name = product.aisle || product.category;
    if(!shelves.has(name)) shelves.set(name,[]);
    shelves.get(name).push(product);
    if (!groups.get(name)?.image) groups.set(name, product);
  }
  const deal = filteredProducts.reduce((best, item) => {
    if (!item.isOnOffer || item.packs?.length || getDiscount(item) <= 0) return best;
    return !best || getDiscount(item) > getDiscount(best) ? item : best;
  }, null);
  const featured = deal || filteredProducts.find(item => item.isSpecial && !item.packs?.length)
    || filteredProducts.find(item => !item.packs?.length);
  const photo = {Fresh:"produce", Kitchen:"meals", Mart:"market"}[mode];
  const hasArea = overview && Boolean(readLocation());
  const heading = {Fresh:"Fruit & vegetables", Kitchen:"Meals, salads & juices", Mart:"Groceries & home care"}[mode];
  const alternatives = overview && !loading && !error
    ? modes.filter(item => item.name !== mode && published.some(p =>
      p.stock > 0 && p.shelf === item.name && (p.homepage==="Both" || p.homepage===(mobile?"Mobile":"Desktop")))) : [];
  const isBrowsing =
    selectedCategory === "All" &&
    !searchQuery.trim();

  /* =========================================
     MAIN WEBSITE
  ========================================= */

  return (
    <>
      <main data-shelf={storefront ? mode : undefined} className={storefront ? "organigo-home shop-front shop-v2" : "organigo-home"}>

        {storefront && browseOnly() && (
          <section className="area-notice" role="status">
            <div><strong>Delivery isn’t available here yet</strong>
              <p>Browse our products. To order, choose an address in our Chaibasa delivery area.</p>
            </div>
            <button type="button" onClick={chooseLocation}>Change location</button>
          </section>
        )}
        {storefront && <nav className="shop-modes" aria-label="Shopping modes">
          {modes.map(item => <Link key={item.name} to={item.to} data-dept={item.name}
            aria-current={!searchQuery.trim() && item.name === mode ? "page" : undefined}
            onClick={() => { setSort(""); setSearchQuery(""); window.dispatchEvent(new Event("organigoSearchReset")); }}>
            <DepartmentPhoto name={item.name} collection="tabs" width={200} priority />
            {item.name}
          </Link>)}
        </nav>}
        {overview && <>
          {!mobile && <section className="department-feature">
            <img className="department-scene" src={"/categories/" + photo + ".jpg"} alt="" fetchPriority="high" />
            <div className="department-copy">
              <span>{brand.name} &nbsp; / &nbsp; {mode}</span>
              <h1>{deal ? getDiscount(deal) + "% off " + deal.name : heading}</h1>
              {featured ? <>
                <p>{!deal && featured.name + " · "}{packLabel(featured.quantity)} &nbsp;
                  <strong>₹{featured.price}</strong> {deal && <del>₹{deal.oldPrice}</del>}
                </p>
                <Link to={"/product/" + featured.id} state={{product:featured}}>
                  {deal ? "View offer" : "View product"} &rarr;
                </Link>
              </> : <>
                <p>{{Fresh:"Whole fruit, seasonal vegetables and fresh cuts.",Kitchen:"Meals, tiffins and juices for your day.",Mart:"Everyday staples and household essentials."}[mode]}</p>
                <a href="#shop-products">Explore {mode} &rarr;</a>
              </>}
            </div>
          </section>}
          {!loading && !error && partners.size > 0 && <nav className="shop-partners" aria-label="Partner stores">
            <strong>Partner stores</strong>
            <Link to={modeLink} aria-current={!seller}>All stores</Link>
            {[...partners].map(([id,name])=><Link key={id} aria-current={seller===id} to={modeLink+"?seller="+encodeURIComponent(id)}>{name}</Link>)}
          </nav>}
          {!loading && !error && groups.size > 0 && <section className="shop-aisles" id="shop-categories">
            <div role="region" aria-label="Shop by category" tabIndex={0}>{[...groups].map(([name, sample]) => <button key={name} type="button" onClick={() => selectCategory(sample.category, sample.category !== name ? "group-"+name : "")}>
              <CatalogPhoto category={name} photos={sample.shelfPhoto && !sample.shelfPhoto.startsWith("/categories/") ? [sample.shelfPhoto,sample.image] : tileNames.includes(name) ? [] : [sample.image,...(Array.isArray(sample.images) ? sample.images : [])]} />
              <span>{name}</span>
            </button>)}</div>
          </section>}
        </>}

        {/* HERO BANNER */}

        {!storefront && (
        <section className="organigo-hero"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocus={() => setPaused(true)}
          onBlur={event => {
            if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false);
          }}>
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
                  {activeHero.product.name}
                </h1>
                <p>{activeHero.product.category} · {activeHero.product.quantity}</p>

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
                  View product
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
                      slideIndex === index
                        ? "active"
                        : ""
                    }
                    onClick={() =>
                      setActiveHeroIndex(index)
                    }
                    aria-label={`Show ${slide.product.name}`}
                    aria-pressed={
                      slideIndex === index
                    }
                  />
                ))}
              </div>
            )}
          </div>

          <div className="hero-visual">
            <SafeImage
              className="hero-real-image"
              preset="detail"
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
        {categories.length > 0 && !storefront && (
          <section id="shop-categories" className="organigo-categories category-explorer">
            {[["All categories", ["All", ...categories]]].map(([title, names]) => {
              const visible = names.filter(name => name === "All" || categories.includes(name));
              if (!visible.length) return null;
              return <div className="category-group" key={title}><h2>{title}</h2>
                <div className="category-list">{visible.map(category => (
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
                    <CatalogPhoto category={category} photos={categoryPictures.get(category)} />
                  </div>

                  <strong>{category === "All" ? "All products" : category}</strong>
                </button>

                ))}</div></div>;
            })}
          </section>
        )}
        {browsingMenu && (
          <section id="shop-categories" className="category-refine category-browser-heading">
            <div className="category-refine-heading">
              <div>
                <button type="button" aria-label="All categories" onClick={() => changeBrowse("Grocery")}>&larr;</button>
                <select className="catalog-section-select" aria-label="Browse category or service"
                  value={serviceMenu && selectedCategory === "All" ? "service:"+service : "category:"+selectedCategory}
                  onChange={event => {
                    const value = event.target.value;
                    setSort("");
                    if (value.startsWith("service:")) changeBrowse(value.slice(8));
                    else selectCategory(value.slice(9));
                  }}>
                  <optgroup label="Services">
                    {SERVICES.filter(({name}) => name === service || published.some(p => p.shelf === mode && p.stock > 0 && serviceFor(p.category) === name)).map(({name}) => <option key={name} value={"service:"+name}>{name}</option>)}
                  </optgroup>
                  {(!serviceMenu || categories.length > 1 || selectedCategory !== "All") &&
                    <optgroup label="Categories">
                      {[...new Set([...categories, selectedCategory])].filter(name => name !== "All" && (name === selectedCategory || productsByCategory.has(name))).map(name =>
                        <option key={name} value={"category:"+name}>{name}</option>)}
                    </optgroup>}
                </select>
              </div>
              {filteredProducts.length > 0 && sortControl}
            </div>
          </section>
        )}
        <div className={browsingMenu ? "category-browser catalog-shelf" : ""}>
          {browsingMenu && subcategories.length > 0 && <nav key={service + selectedCategory} className="category-sidebar" aria-label="Subcategories">
            {[{_id:"",name:"All",image:""}, ...subcategories].map(item => <button key={item._id} type="button"
              aria-pressed={effectiveSubcategory === String(item._id)}
              onClick={() => {
                changeBrowse(service, selectedCategory, String(item._id));
                document.getElementById("shop-categories")?.scrollIntoView({block:"start"});
              }}>
              <CategoryPhoto item={item} products={availableProducts} service={service} produce={selectedCategory === PRODUCE}
                allImage={serviceMenu ? [SERVICE_PHOTOS[service]] : categoryPictures.get(selectedCategory) || [CATEGORY_IMAGES[selectedCategory]]} />
              <span>{item.name}</span>
            </button>)}
          </nav>}
        {/* PRODUCT AREA */}

        <div
          key={JSON.stringify([service,selectedCategory,effectiveSubcategory,sort])}
          id="shop-products"
          className="organigo-shopping-area"
        >
          {overview && !loading && !error && filteredProducts.length>0 &&
            <div className="shop-list-controls">
              <div><h2>{mode === "Kitchen" ? "Meals, salads & juices" : mode === "Fresh" ? "Fresh picks" : "Groceries & essentials"}</h2>
                <small aria-live="polite">{filteredProducts.length} in stock</small></div>
              {sortControl}
            </div>}
          {loading ? (
            <section className="organigo-products-section">
              <div className="section-heading">
                <h2>Loading products</h2>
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
          ) : !storefront && !serviceMenu && isBrowsing && availableProducts.length > 0 && !sort ? (
            <>
              {/* CATEGORY WISE PRODUCTS */}

              {categories.map((category) =>
                renderProductSection(
                  category,

                  productsByCategory.get(category) || [],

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
              {!browsingMenu && !overview && <div className="section-heading">
                <div>
                  <span className="section-label">
                    FRESH PICKS FOR YOU
                  </span>

                  <h2>
                    {searchQuery.trim()
                      ? `Search results for "${searchQuery}"`
                      : selectedCategory === "All"
                      ? service === "Grocery" ? "Fresh picks" : service
                      : selectedCategory}
                  </h2>
                </div>

                {storefront && searchQuery.trim() && filteredProducts.length > 0 && sortControl}
              </div>}

              {overview && !sort && shelves.size>0 ? [...shelves].map(([name,items])=>{
                const sample=items[0];
                return <section className="market-row" key={name}>
                  <div className="market-row-title">
                    <h3>{["Fruits","Vegetables"].includes(name)?"Fresh "+name.toLowerCase():name}</h3>
                    {!seller && items.length>6 && <button type="button" onClick={()=>selectCategory(sample.category,sample.category!==name?"group-"+name:"")}>See all ({items.length}) &rarr;</button>}
                  </div>
                  <div className="organigo-product-grid" data-size={items.length}>
                    {(seller?items:items.slice(0,6)).map(renderProductCard)}
                  </div>
                </section>;
              }) : filteredProducts.length > 0 ? (
                <div className="organigo-product-grid" data-size={filteredProducts.length}>
                  {filteredProducts.map(
                    renderProductCard
                  )}
                </div>
              ) : (
                overview ? <><section className="shop-availability" aria-live="polite">
                  <div>
                    <h2>{seller ? "No items from this store" : hasArea ? "No items in "+mode+" here yet" : "Where should we deliver?"}</h2>
                    <p>{seller ? "See other stores in your area." : hasArea ? "Try another delivery address or check back later." : "Select your area to see local stock and prices."}</p>
                  </div>
                  {seller ? <Link to={modeLink}>All stores &rarr;</Link> :
                    <button type="button" onClick={chooseLocation}>{hasArea ? "Change location" : "Choose location"} &rarr;</button>}
                  {hasArea && <button type="button" onClick={()=>{setLoading(true);loadProducts()}}>Refresh stock</button>}
                  {alternatives.map(item=><Link key={item.name} to={item.to} data-dept={item.name}>Shop {item.name} &rarr;</Link>)}
                </section>
                <nav className="shop-assist" aria-label="Shopping help">
                  <Link to="/about/delivery">Delivery information <span aria-hidden="true">&rarr;</span></Link>
                  <Link to="/about/help">Help &amp; support <span aria-hidden="true">&rarr;</span></Link>
                </nav></> :
                <div className="organigo-empty-state" role="status">
                  {browsingMenu ? <div className="empty-selection" aria-hidden="true">
                    {effectiveSubcategory ? <CategoryPhoto item={subcategories.find(item => String(item._id) === effectiveSubcategory)}
                      products={availableProducts} produce={selectedCategory === PRODUCE} service={service} /> :
                      serviceMenu ? <img src={SERVICE_PHOTOS[service]} alt="" /> :
                      <CatalogPhoto category={selectedCategory} photos={categoryPictures.get(selectedCategory)} />}
                  </div> : <Icon name="search" size={42} />}
                  <h3>{searchQuery.trim() ? "No products found" : "No items available"}</h3>

                  <p>
                    {searchQuery.trim()
                      ? "Try searching for another product."
                      : "Check your delivery address or try another department."}
                  </p>

                  <button
                    onClick={() =>
                      effectiveSubcategory ? changeBrowse(service, selectedCategory) : serviceMenu ? changeBrowse("Grocery") : selectCategory("All")
                    }
                  >
                    {effectiveSubcategory ? "Show all items" : "Browse groceries"}
                  </button>
                </div>
              )}
            </section>
          )}
        </div>

        </div>

        {browsingMenu && !loading && !error && <CatalogGuide title={menuTitle} products={filteredProducts} options={subcategories} />}
        {/* ORGANIGO BENEFITS */}

        {!storefront && <section className="organigo-benefits">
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
        </section>}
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