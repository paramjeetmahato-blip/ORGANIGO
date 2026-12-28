import ShopFilters from "../components/ShopFilters";
import {keys, matchesShop} from "../utils/shopFilters.mjs";
import "../styles/customer/ShopPolish.css";
import MarketplaceSections, {Discovery} from "../components/MarketplaceSections";
import FoodMark from "../components/FoodMark";
import { bindSelectedSeller } from "../utils/selectedSeller.mjs";
import { photoChoices } from "../utils/prepPhotos.mjs";
import { packLabel } from "../utils/packLabel.mjs";
import { browseOnly, catalogHeaders } from "../utils/deliveryZones";
import { readLocation } from "../utils/customerLocation";
import { department, isShop, modes, partnerStores } from "../utils/entry.mjs";
import {useBrand} from "../branding/brand";
import CatalogGuide from "../components/CatalogGuide";
import { imageCandidates, responsiveImageSet } from "../utils/optimizedImage.mjs";
import "../styles/customer/ImagePerformance.css";
import { readCategories, rememberCategories } from "../services/categoryCache";
import { fetchPublicProducts, fetchPublicMetadata } from "../services/productApi";
import { storefrontError } from "../services/publicReadGate.mjs";
import { useRef, useEffectEvent, useEffect, useState, useCallback, useMemo } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import API_BASE_URL from "../services/api";
import { useCart } from "../context/CartContext";
import { cartIdentity } from "../utils/cartIdentity.mjs";
import { serviceFor, shelfFor, visibleListings, catalogEvent, catalogKey } from "../utils/storeCatalog";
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
import "../styles/customer/Marketplace.css";


import "../styles/customer/ProductCardsV8.css";
import "../styles/customer/MobileShoppingV9.css";
import "../styles/customer/ShoppingV10.css";

import "../styles/customer/PartnerStoresV12.css";

import "../styles/customer/MarketplaceV148.css";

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
  "Fresh Cut": "/categories/harvest-box.jpg",
  "Cut Fruits": "/categories/harvest-box.jpg",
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
  if (/^cut fruits?$/i.test(item.name) && (!item.image || item.image.startsWith("/categories/"))) return <SafeImage src={CATEGORY_IMAGES["Cut Fruits"]} alt="" preset="thumbnail" />;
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
      srcSet={attempt === 0 && preset === "card" && current !== src ? responsiveImageSet(src) : undefined}
      sizes={preset === "card" ? "(max-width: 600px) 46vw, 220px" : undefined}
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


/* ORGANIGO V14.4G MARKETPLACE IMAGES */
const marketplaceImages = {
  "Fresh": "/categories/fruits.webp",
  "Kitchen": "/categories/school-tiffin.webp",
  "Mart": "/categories/staples.webp",
  "Hero": "/services/table.jpg"
};

const shelfTitles = {
  Fresh: "Fruit & vegetables",
  Kitchen: "From our kitchen",
  Mart: "Groceries & essentials"
};

function jumpToShelf(id) {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.getElementById(id)?.scrollIntoView({behavior: reduced ? "instant" : "smooth"});
}

// Animate each card once, when it reaches the viewport. Cards stay readable
// before hydration and if the browser does not support IntersectionObserver.
let shelfObserver;
function revealCard(node) {
  if (!node || !window.IntersectionObserver ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  shelfObserver ??= new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      shelfObserver.unobserve(entry.target);
      entry.target.classList.add("card-arrival");
    }
  }, {threshold: 0.08});
  shelfObserver.observe(node);
  return () => shelfObserver.unobserve(node);
}

function ProductShelf({ name, children, seeAll }) {
  const rail = useRef(null);
  const [bounds, setBounds] = useState({start:true, end:true});
  useEffect(() => {
    const el = rail.current;
    const update = () => {
      const start = el.scrollLeft <= 1;
      const end = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1;
      setBounds(prev => prev.start === start && prev.end === end ? prev : {start,end});
    };
    const observer = new ResizeObserver(update);
    observer.observe(el);
    el.addEventListener("scroll", update, {passive:true});
    update();
    return () => {
      observer.disconnect();
      el.removeEventListener("scroll", update);
    };
  }, [children.length]);
  function slide(direction) {
    rail.current.scrollBy({
      left: direction * rail.current.clientWidth * .9,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"
    });
  }
  return <section className="market-row">
    <div className="market-row-title">
      <h3>{name}</h3>
      {seeAll}
      {!(bounds.start && bounds.end) && <div className="rail-controls">
        <button type="button" disabled={bounds.start} aria-label={"Previous " + name} onClick={() => slide(-1)}>&larr;</button>
        <button type="button" disabled={bounds.end} aria-label={"Next " + name} onClick={() => slide(1)}>&rarr;</button>
      </div>}
    </div>
    <div ref={rail} className="organigo-product-grid um-products listing-grid shelf-rail"
      role="region" aria-label={name} tabIndex={bounds.start && bounds.end ? -1 : 0}>
      {children}
    </div>
  </section>;
}

const windowPhotos = {
  Fresh: ["harvest-combo.jpg", "card-mango.jpg", "harvest-cups.jpg", "harvest-banner.jpg"],
  Kitchen: ["card-feast.jpg", "card-tiffin.jpg", "card-fastfood.jpg"],
  Mart: ["card-pantry.jpg", "card-care.jpg"]
};

function DepartmentWindow({m, paused, delay}) {
  const slides = windowPhotos[m.name];
  const [index, setIndex] = useState(0);
  const [hold, setHold] = useState(false);
  const touch = useRef(null);
  const swiped = useRef(false);
  const action = {Fresh:"Shop Harvest", Kitchen:"Order Food", Mart:"Shop Groceries"}[m.name];
  useEffect(() => {
    if (paused || hold) return;
    const timer = setInterval(() => setIndex(i => (i+1)%slides.length), 4200+delay);
    return () => clearInterval(timer);
  }, [paused, hold, delay, slides]);
  return <Link to={m.to} data-dept={m.name}
    onPointerEnter={e=>{if(e.pointerType==="mouse")setHold(true)}} onPointerLeave={()=>setHold(false)}
    onFocus={e=>setHold(e.currentTarget.matches(":focus-visible"))} onBlur={()=>setHold(false)}
    onPointerDown={e=>{
      swiped.current=false;
      touch.current=e.pointerType==="touch" ? [e.clientX,e.clientY] : null;
    }}
    onPointerCancel={()=>{touch.current=null}}
    onPointerUp={e=>{
      if(!touch.current)return;
      const [x,y]=touch.current;
      touch.current=null;
      const dx=e.clientX-x;
      if(Math.abs(dx)>26 && Math.abs(dx)>Math.abs(e.clientY-y)){
        swiped.current=true;
        setIndex(i=>(i+slides.length+(dx<0?1:-1))%slides.length);
      }
    }}
    onClick={e=>{if(swiped.current && e.detail!==0)e.preventDefault();swiped.current=false}}
    onKeyDown={e=>{
      if(["ArrowRight","ArrowLeft"].includes(e.key)){
        e.preventDefault();
        setIndex(i=>(i+slides.length+(e.key==="ArrowRight"?1:-1))%slides.length);
      }
    }}>
    <span className="window-photos" aria-hidden="true">
      {slides.map((file,i)=><span key={file} data-visible={index===i} className="window-slide">
        <img src={"/categories/"+file} width="1080" height="360"
          alt="" decoding="async" fetchPriority={i===0?"auto":"low"}/>
      </span>)}
    </span>
    <span className="window-caption">
      <strong>{m.label}</strong>
      <b>{action}
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none"
          stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2 8h12m-5-5 5 5-5 5" />
        </svg>
      </b>
    </span>
  </Link>;
}

function DepartmentWindows(){
  const [paused,setPaused]=useState(false);
  const [reduce,setReduce]=useState(()=>window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(()=>{
    const media=window.matchMedia("(prefers-reduced-motion: reduce)");
    const update=()=>setReduce(media.matches);
    media.addEventListener("change",update);
    return ()=>media.removeEventListener("change",update);
  },[]);
  return <nav className="shop-windows" aria-label="Marketplace departments">
    {modes.map((m,i)=><DepartmentWindow key={m.name} m={m} delay={i*650} paused={paused||reduce}/>)}
    {!reduce && <button type="button" className="window-pause" aria-label={paused?"Play department photos":"Pause department photos"}
      onClick={()=>setPaused(value=>!value)}>
      <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        <path d={paused?"M4 2v12l10-6z":"M3 2h4v12H3zM9 2h4v12H9z"}/>
      </svg>
    </button>}
  </nav>;
}

function Home() {
  const [discovery,setDiscovery]=useState(null);
  const [photoIds, setPhotoIds] = useState({});
  const brand = useBrand();
  const navigate = useNavigate();
  const location = useLocation();
  const storefront = isShop(location.pathname);
  const params = new URLSearchParams(location.search);
  const requestedStore = params.get("seller");

  const {
    cartItems,
    addToCart,
    increaseQuantity,
    decreaseQuantity,
    cartCount,

  } = useCart();

  const [localSort,setSort]=useState("");
  const sort=storefront?params.get("sort")||"":localSort;
  const updateShop=values=>{
    const next=new URLSearchParams(location.search);
    next.delete("limit");
    for(const [key,value] of Object.entries(values)) value?next.set(key,value):next.delete(key);
    navigate({pathname:location.pathname,search:next.toString()},{replace:true,preventScrollReset:true});
  };
  const limit=Math.max(24,Math.floor(Number(params.get("limit"))||24));
  const filterState=useMemo(()=>{
    const query=new URLSearchParams(location.search);
    return storefront?Object.fromEntries(keys.map(k=>[k,query.get(k)])):{};
  },[location.search,storefront]);
  const scoped=department(location.pathname,params.get("mode"));
  const view=!requestedStore && scoped?params.get("view"):"";
  const directoryView=(scoped?.name==="Kitchen" && ["own","restaurants"].includes(view)) || (scoped?.name==="Mart" && view==="stores");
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
  const [partnerDirectory, setPartnerDirectory] = useState([]);
  const selectedCategory = storefront
    ? shopCategory(params.get("category") || "All")
    : previewBrowse.category;
  const selectedSubcategory = storefront
    ? params.get("subcategory") || ""
    : previewBrowse.subcategory;
  const [globalQuery,setSearchQuery]=useState(location.state?.accountQuery || "");
  const searchQuery=(storefront && params.get("q"))||globalQuery;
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

  // V1483_SMART_LOCATION_REFRESH
  const deliveryScope = JSON.stringify(catalogHeaders());
  const [catalogScope, setCatalogScope] = useState([deliveryScope, storefront, requestedStore]);

  if (!Object.is(catalogScope[0], deliveryScope) || !Object.is(catalogScope[1], storefront) || !Object.is(catalogScope[2], requestedStore)) {
    setCatalogScope([deliveryScope, storefront, requestedStore]);
    setProducts([]);
    setPartnerDirectory([]);
    setDiscovery(null);
    setPhotoIds({});
    setError("");
    setLoading(true);
  }

  useEffect(() => {
    const controller = new AbortController();
    if (storefront) {
      fetchPublicMetadata("/categories", {}, 300000)
        .then(data => {
          if (!controller.signal.aborted && Array.isArray(data?.categories)) {
            const active = data.categories.filter(item => item.isActive !== false);
            setCategoryInfo(active);
            rememberCategories(API_URL, active);
          }
        })
        .catch(() => {}); // Keep the product-based category fallback when offline.
    }
    if (storefront) {
      const point = readLocation();
      const lat = point?.latitude, lng = point?.longitude;
      const actual = !browseOnly() && Number.isFinite(lat) && Number.isFinite(lng);
      fetchPublicMetadata("/products/partners?discovery=1" + (actual ? "" : "&browse=chaibasa"),
        actual ? {"X-Delivery-Lat": String(lat), "X-Delivery-Lng": String(lng)} : {},
        60000
      ).then(data => {
        if (!data?.success || !Array.isArray(data.stores)) throw Error("Directory unavailable");
        if (!controller.signal.aborted) {
          setPartnerDirectory(data.stores);
          setDiscovery({...data,preview:!actual || data.preview});
        }
      }).catch(() => {if(!controller.signal.aborted)setDiscovery({error:true})});
    }
    async function fetchProducts() {
      const productList = await fetchPublicProducts(requestedStore);

      const formattedProducts = productList
        .map(product => bindSelectedSeller(product, requestedStore))
        .filter(Boolean)
        .map((product) => ({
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
      setError(storefrontError(err));
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });

    return () => controller.abort();
  }, [catalogVersion, storefront, requestedStore, deliveryScope]);

  /* =========================================
     CATEGORY NAVIGATION
  ========================================= */

  const browseIsStorefront = Boolean(storefront);

  const changeBrowse = useCallback((
    nextService,
    category = "All",
    subcategory = "",
    replaceHistory = false
  ) => {
    if (!browseIsStorefront) {
      setPreviewBrowse({
        service: nextService,
        category,
        subcategory
      });
      return;
    }

    const next = new URLSearchParams(location.search);

    const current = department(location.pathname, next.get("mode"));
    if (!current) next.delete("seller");
    const configured=categoryInfo.find(row=>!row.parentCategory && normalizeCategory(row.name)===category)?.department;
    const target=department("/",shelfFor(category,configured,nextService));
    const pathname = current && next.has("seller") ? current.to : category === "All"
      ? current?.to || (nextService === "Grocery" ? "/shop" : target.to)
      : target.to;
    // SELLER_DEPARTMENT_RESET_V1
    if (pathname !== location.pathname) {
      next.delete("seller");
    }

    next.delete("q"); next.delete("limit"); next.delete("view"); next.delete("mode");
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

    if (pathname !== location.pathname || search !== location.search.slice(1)) {
      navigate({
        pathname,
        search: search ? "?" + search : ""
      }, { replace: replaceHistory });
    }
  }, [browseIsStorefront, location.pathname, location.search, navigate, setPreviewBrowse, categoryInfo]);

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
    // V1482_MARKETPLACE_REFRESH
    let previousScope = deliveryScope;

    const handleLocation = () => {
      const nextScope = JSON.stringify(catalogHeaders());

      if(nextScope === previousScope) return;

      previousScope = nextScope;
      loadProducts();
    };
    const handleProductUpdate = () => loadProducts();
    const handleStorage = event => {
      if (event.key === "organigoSelectedLocation" ||
          event.key === "organigoDeliverySettings" ||
          event.key === null) handleLocation();
      else if (event.key === catalogKey) loadProducts();
    };
    // V146_PRODUCT_REFRESH_THROTTLE
    let lastRefresh = 0;

    const refreshOnReturn = () => {
      if (document.visibilityState !== "visible") return;

      const now = Date.now();

      if (now - lastRefresh < 30000) return;

      lastRefresh = now;
      loadProducts();
    };
    if (storefront) {
      window.addEventListener("storage", handleStorage);
      document.addEventListener("visibilitychange", refreshOnReturn);
      window.addEventListener("focus", refreshOnReturn);
      window.addEventListener("organigoSelectedAddressUpdated", handleLocation);
      window.addEventListener("organigoDeliverySettingsUpdated", handleLocation);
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
      window.removeEventListener("organigoSelectedAddressUpdated", handleLocation);
      window.removeEventListener("organigoDeliverySettingsUpdated", handleLocation);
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
  }, [loadProducts, storefront, changeBrowse, service, deliveryScope]);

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
        shelfPhoto:category?.image, shelf:shelfFor(sourceCategory, category?.department || product.department) };
    });
  }, [products, categoryInfo]);

  const overview = storefront && selectedCategory === "All" && service === "Grocery" && !searchQuery.trim();
  const mode = (!overview && location.pathname === "/shop" ? null :
    department(location.pathname, params.get("mode")))?.name ||
    (overview ? "Fresh" : shelfFor(selectedCategory, undefined, service));
  const seller = params.get("seller");
  const unified = overview && !seller && !department(location.pathname, params.get("mode"));
  const marketplaceProducts = visibleListings(published, mobile);
  const catalog = useMemo(() => {
    if (seller && storefront) {
      return published.filter(p =>
        p.isPartner &&
        String(p.storeId) === String(seller) &&
        p.shelf === mode
      );
    }
    if (scoped && (searchQuery.trim() || selectedCategory==="Special Offers")) return published.filter(p=>p.shelf===mode);
    if (!storefront || searchQuery.trim() || selectedCategory === "Special Offers") return published;
    if (overview) return published.filter(p => p.shelf===mode &&
      (p.homepage==="Both" || p.homepage===(mobile?"Mobile":"Desktop")))
      .sort((a,b)=>a.displayOrder-b.displayOrder);
    return published.filter(product => product.shelf === mode && (selectedCategory !== "All" || serviceFor(product.category) === service));
  }, [published, scoped, service, storefront, searchQuery, overview, mode, mobile, seller, selectedCategory]);

  const availableProducts = useMemo(() => {
    return catalog.filter(
      (product) => filterState.stock==="out" ? Number(product.stock)===0 : Number(product.stock)>0
    );
  }, [catalog,filterState]);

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
      return matchesShop(product,filterState) && (!seller || (product.isPartner && product.storeId === seller)) && matchesSearch && matchesCategory && matchesSubcategory;
    });

    if (sort === "new") return matches.sort((a,b)=>new Date(b.createdAt||0)-new Date(a.createdAt||0));
    if (sort === "low") return matches.sort((a, b) => a.price - b.price);
    if (sort === "high") return matches.sort((a, b) => b.price - a.price);
    if (sort === "discount") return matches.sort((a, b) => getDiscount(b) - getDiscount(a));
    return matches;
  }, [availableProducts, selectedCategory, effectiveSubcategory, searchQuery, sort, seller,filterState]);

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
        cartIdentity(item),
        Number(item.quantity),
      ])
    );
  }, [cartItems]);

  /* =========================================
     PRODUCT DETAILS
  ========================================= */

  const openProductDetails = (product) => {
    navigate(`/product/${product.id}${requestedStore ? "?seller="+encodeURIComponent(requestedStore) : ""}`, {
      state: { product },
    });
  };

  /* =========================================
     PRODUCT CARD
  ========================================= */

  const addFromCard = (button, product) => {
    const controls = button.closest(".product-bottom");
    if (
      (product.requestedStoreId || null) !==
      (requestedStore || null)
    ) return;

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
    const options = photoChoices(listing).filter(pack=>matchesShop({...listing,packs:[pack]},filterState));
    const matchingPack = (filterState.pack || filterState.prep || filterState.offer || filterState.max) && listing.packs?.find(pack=>matchesShop({...listing,packs:[pack]},filterState));
    const selected = options.find(option => option.id === photoIds[listing.id]) || matchingPack || options[0];
    const product = selected ? {...listing, image:selected.image, quantity:selected.unit, price:selected.price, oldPrice:selected.originalPrice || selected.oldPrice || 0} : listing;
    const select = id => setPhotoIds(prev => ({...prev,[listing.id]:id}));
    const detailState = {product:listing, packId:selected?.id};
    const lineIdentity = cartIdentity(product);
    const quantity = cartQuantities.get(lineIdentity) || 0;
    const discount = getDiscount(product);
    const stock = Number(product.stock);

    return (
      <article
        ref={storefront ? revealCard : undefined}
        className="organigo-product-card product-card-v8"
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
          to={`/product/${product.id}${requestedStore ? "?seller="+encodeURIComponent(requestedStore) : ""}`}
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
              to={`/product/${product.id}${requestedStore ? "?seller="+encodeURIComponent(requestedStore) : ""}`}
              state={detailState}
            >
              <FoodMark type={product.foodType}/>{product.name}
            </Link>
          </h3>

          {/* MARKETPLACE_PRODUCT_V8 */}
          {storefront && <span className="shop-stock" data-low={stock<=3}>{stock===0?"Sold out":stock <= 3 ? `Only ${stock} left` : "In stock"}</span>}
          <p className="product-unit" style={product.quantity?.includes?.(" | ") ? {whiteSpace:"normal",height:"auto",display:"block",lineHeight:1.45} : undefined}>
            {packLabel(product.quantity)}
            {selected?.cuttingPaise > 0 && <small className="cut-note">
              Includes &#8377;{selected.cuttingPaise / 100} {selected.unit.startsWith("Peeled") ? "peeling" : "cutting"}
            </small>}
            {product.storeName && (product.isPartner || !storefront) && <small className="seller-label">{product.storeName}</small>}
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

            {stock===0?<button disabled className="product-add-button">Sold out</button>:product.packs?.length ? (
              <Link className="product-add-button pack-link" to={`/product/${product.id}${requestedStore ? "?seller="+encodeURIComponent(requestedStore) : ""}`} state={detailState}>
                {product.packs.length} options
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
                    decreaseQuantity(lineIdentity)
                  }
                >
                  −
                </button>

                <span key={quantity}>{quantity}</span>

                <button
                  type="button"
                  disabled={quantity >= stock}
                  aria-label={`Add one ${product.name}`}
                  onClick={() =>
                    increaseQuantity(lineIdentity)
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
      onChange={event => storefront?updateShop({sort:event.target.value}):setSort(event.target.value)}>
      <option value="">Sort by</option>
      <option value="new">Newest first</option>
      <option value="low">Price: low to high</option>
      <option value="high">Price: high to low</option>
      <option value="discount">Top discounts</option>
    </select>
  );

  const chooseLocation = () => window.dispatchEvent(new Event("organigoChooseDelivery"));
  // PARTNER_CARDS_V12_2: only show stores with matching public catalogue items.
  const renderPartnerCards = (dept, rows) => {
    const ids = partnerStores(rows);
    const stores = partnerDirectory.filter(store => ids.has(store.storeId));

    if (!stores.length) return (
      <section className="partner-v12" data-dept={dept}
        aria-label="Local partner stores">
        <h3>{{
          Fresh: "Local fresh produce stores",
          Kitchen: "Local hotels, restaurants & dhabas",
          Mart: "Local grocery & supermarkets"
        }[dept]}</h3>

        <div className="og-partner-empty">
          <div>
            <strong>{{
              Fresh: "Fresh produce partners",
              Kitchen: "Discover local food partners",
              Mart: "Shop from local grocery stores"
            }[dept]}</strong>
            <p>No partner stores available in this area yet.</p>
          </div>
          <span>Coming soon</span>
        </div>
      </section>
    );

    const labels = {HOTEL:"Hotel",CAFE:"Café",DHABA:"Dhaba",RESTAURANT:"Restaurant", GROCERY:"Grocery store", SUPERMARKET:"Supermarket", FRUIT_VEGETABLE:"Fresh produce", DAIRY:"Dairy", BAKERY:"Bakery", MALL:"Retail store", OTHER:"Local partner"};
    return <section className="partner-v12" data-dept={dept} aria-label="Partner stores">
      <h3>{{Fresh:"Fresh produce partners",Kitchen:"Partner hotels & restaurants",Mart:"Partner grocery stores"}[dept]}</h3>
      <div className="partner-v12-grid">{stores.map(store => {
        const items = rows.filter(p => p.isPartner && p.storeId === store.storeId);
        const photos = [...new Set(items.map(p=>p.image).filter(Boolean))].slice(0,3);
        return <Link className="partner-v12-card" key={store.storeId} to={department("/",dept).to+"?seller="+encodeURIComponent(store.storeId)}>
          <div className="partner-v12-photos">{photos.length ? photos.map(src=><SafeImage key={src} src={src} alt="" preset="thumbnail"/>) : <Icon name="image"/>}</div>
          <div className="partner-v12-copy"><small>{labels[store.businessType] || "Local partner"}</small><strong>{store.name}</strong><span>{[store.city,items.length+" available listings"].filter(Boolean).join(" · ")}</span><b>View store →</b></div>
        </Link>;
      })}</div>
    </section>;
  };
  const partners = partnerStores(availableProducts);
  const modeLink = department("/", mode).to;
  const directoryLink=modeLink+(mode==="Kitchen"?"?view=restaurants":mode==="Mart"?"?view=stores":"");
  const selectedStore = partnerDirectory.find(
    store => String(store.storeId) === String(seller)
  );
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
  const photo = marketplaceImages[mode];
  const hasArea = overview && Boolean(readLocation());
  const heading = {Fresh:"Fruit & vegetables", Kitchen:"Meals & tiffins", Mart:"Groceries & home care"}[mode];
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
      <main data-shelf={storefront && !unified ? mode : undefined} className={storefront ? "organigo-home shop-front shop-v2" : "organigo-home"}>

        {storefront && browseOnly() && (
          <section className="area-notice" role="status">
            <div><strong>Delivery isn’t available here yet</strong>
              <p>Browse freely. Select a Chaibasa delivery address to order.</p>
            </div>
            <button type="button" onClick={chooseLocation}>Change location</button>
          </section>
        )}
        {/* UNIFIED_MARKETPLACE_V4 */}
        {unified ? <div className="unified-marketplace marketplace-premium">{/* MARKETPLACE_PREMIUM_V5 */}
          <section className="market-cover">
            <div>
              <small>{brand.name} / MARKETPLACE</small>
              <h1>Fresh picks. <em>Ready meals.</em></h1>
              <p>Stock your pantry or let our kitchen take care of lunch.</p>
              <button type="button" onClick={() => jumpToShelf("um-Kitchen")}>Explore the kitchen &rarr;</button>
            </div>
            <SafeImage src={marketplaceImages.Hero} alt="" lazy={false} />
          </section>
          <DepartmentWindows />
          <MarketplaceSections directory={discovery} products={marketplaceProducts}
            loading={loading} error={error} retry={loadProducts} renderProduct={renderProductCard}
            brand={brand.name} Photo={SafeImage} />
          {/* V1483_INSTANT_MARKETPLACE */}
          {loading ? modes.map(m=>(
            <section
              key={m.name}
              id={"um-"+m.name}
              className="um-section"
              data-dept={m.name}
              aria-busy="true"
            >
              <div className="um-heading">
                <div>
                  <small>{m.label}</small>
                  <h2>{shelfTitles[m.name]}</h2>
                  <p role="status">Loading products…</p>
                </div>
                <Link to={m.to}>View all →</Link>
              </div>
              <div className="um-products organigo-product-grid">
                {Array.from({length:6},(_,i)=>(
                  <div
                    key={i}
                    className="og-market-skeleton"
                    aria-hidden="true"
                  >
                    <div className="og-skeleton-photo"/>
                    <div className="og-skeleton-line"/>
                    <div className="og-skeleton-line short"/>
                    <div className="og-skeleton-bottom"/>
                  </div>
                ))}
              </div>
            </section>
          )) : error ? <div role="alert">{error} <button type="button" onClick={()=>{setLoading(true);loadProducts();}}>Retry</button></div> : modes.map(m=>{
            const rows = marketplaceProducts.filter(p => p.shelf === m.name);
            const ownKitchen = m.name === "Kitchen" && rows.length > 0 && rows.every(p => !p.isPartner);
            // V14.4I: prioritize genuine offers
            const offerScore = p =>
              p.isOnOffer && !p.packs?.length
                ? Math.max(0, getDiscount(p))
                : 0;

            const featuredRows = [...rows].sort(
              (a,b) => offerScore(b) - offerScore(a)
            );

            const cats = new Map();
            for(const p of rows) if(!cats.has(p.aisle || p.category)) cats.set(p.aisle || p.category,p);
            const title = m.name === "Kitchen" && !ownKitchen ? "Local meals" : shelfTitles[m.name];
            return <section key={m.name} id={'um-'+m.name} className="um-section" data-dept={m.name}>
              <div className="um-heading"><div><small className="market-kicker">{ownKitchen ? brand.name + " " : ""}{m.label}</small><h2 ref={revealCard}>{title.split(" ").map((word,i) =>
                <span className="shelf-word" key={i} style={{"--word":i}}>{word} </span>)}</h2><p>{rows.length} products available</p></div><Link to={m.to}>View all →</Link></div>
              {cats.size>0 && <div className="um-categories">{[...cats].map(([name,p])=>{
                const q = new URLSearchParams({category:p.category});
                const svc = serviceFor(p.category); if(svc!=='Grocery')q.set('service',svc);
                if(name!==p.category)q.set('subcategory','group-'+name);
                return <Link key={name} to={m.to+'?'+q.toString()}><SafeImage src={categoryInfo.find(c => c.name === name && c.image && (name !== "Fresh Cut" || !c.image.startsWith("/categories/")))?.image || CATEGORY_IMAGES[name] || categoryInfo.find(c => c.name === name)?.image || p.image || p.shelfPhoto} extras={[p.image,p.shelfPhoto,...(p.images || [])]} alt="" preset="thumbnail"/><strong>{name}</strong></Link>;
              })}</div>}
              {rows.length ? <div className="um-products organigo-product-grid">{featuredRows.slice(0,mobile?4:6).map(renderProductCard)}</div> : <p className="um-empty">Products are not available here yet.</p>}
            </section>;
          })}
        </div> : <>
        {storefront && <nav className="shop-modes" aria-label="Shopping modes">
          <Link to="/shop" onClick={()=>{setSearchQuery("");setSort("");window.dispatchEvent(new Event("organigoSearchReset"));}}>&larr; Shop</Link>
          {modes.map(item => <Link key={item.name} to={item.to} data-dept={item.name}
            aria-current={!searchQuery.trim() && item.name === mode ? "page" : undefined}
            onClick={() => { setSort(""); setSearchQuery(""); window.dispatchEvent(new Event("organigoSearchReset")); }}>
            <SafeImage src={marketplaceImages[item.name]} alt="" preset="thumbnail" />
            {item.label}
          </Link>)}
        </nav>}
        {scoped && !seller && <div className="shop-switch">
          <h1>{scoped.label}</h1>
          {mode!=="Fresh" && <nav aria-label="Browse department">
            {(mode==="Kitchen"?[["","All food"],["own","Our Kitchen"],["restaurants","Restaurants"]]:[["","Shop by product"],["stores","Shop by store"]]).map(([id,title])=>
              <Link key={id} to={modeLink+(id?"?view="+id:"")} aria-current={(view||"")===id?"page":undefined}>{title}</Link>)}
          </nav>}
          <input type="search" aria-label={"Search "+scoped.label} placeholder={"Search "+scoped.label} value={searchQuery}
            onChange={e=>{setSearchQuery("");updateShop({q:e.target.value})}}/>
        </div>}
        {directoryView ? <div className="og-market">
          {loading || !discovery ? <p role="status">Loading nearby options...</p> : error || discovery.error ?
            <p role="alert">Unable to load this area. <button onClick={loadProducts}>Retry</button></p> :
            view==="own"?<><ShopFilters rows={catalog} params={params} update={updateShop} mode={mode}/><MarketplaceSections kitchenOnly directory={discovery} products={filteredProducts}
              renderProduct={renderProductCard} Photo={SafeImage} brand={brand.name}/></> :
            <Discovery directory={discovery} products={marketplaceProducts} food={mode==="Kitchen"} shelf={mode} query={searchQuery} Photo={SafeImage}/>}
        </div> : <>
        {!scoped && storefront && searchQuery.trim() && discovery && !discovery.error && <div className="og-market">{[true,false].map(food=>
          <Discovery key={String(food)} food={food} directory={discovery} products={marketplaceProducts} query={searchQuery} Photo={SafeImage}/>)}</div>}
        {seller && storefront && <section className="partner-storefront-v12">
          <Link to={directoryLink}>← All stores</Link>
          <div className="partner-storefront-title">
            <h1>{selectedStore?.name || "Partner store"}</h1>
            <p>{[selectedStore?.businessType?.replaceAll("_"," "),selectedStore?.city].filter(Boolean).join(" / ") || mode}</p>
            {catalog[0]?.image && <SafeImage className="store-sample" src={catalog[0].image} alt="" preset="thumbnail"/>}
          </div>
          <input
            type="search"
            aria-label="Search this store"
            placeholder="Search products in this store"
            value={searchQuery}
            onChange={event => {setSearchQuery("");updateShop({q:event.target.value})}}
          />
        </section>}
        {(scoped||seller) && !loading && !error && <ShopFilters rows={catalog} params={params} update={updateShop} mode={mode}/>}
        {overview && <>
          {!seller && filterState.stock!=="out" && <section className="department-feature">
            <SafeImage className="department-scene" src={featured?.image || photo} extras={[...(featured?.images || []), photo]} alt="" lazy={false} />
            <div className="department-copy">
              <span>{brand.name} &nbsp; / &nbsp; {department("/",mode)?.label}</span>
              <h1>{deal ? getDiscount(deal) + "% off " + deal.name : heading}</h1>
              {featured ? <>
                <p>{!deal && featured.name + " · "}{packLabel(featured.quantity)} &nbsp;
                  <strong>₹{featured.price}</strong> {deal && <del>₹{deal.oldPrice}</del>}
                </p>
                <Link to={"/product/" + featured.id} state={{product:featured}}>
                  {deal ? "View offer" : "View product"} &rarr;
                </Link>
              </> : <>
                <p>{{Fresh:"Whole fruit, seasonal vegetables and fresh cuts.",Kitchen:"Meals and tiffins for your day.",Mart:"Everyday staples and household essentials."}[mode]}</p>
                <a href="#shop-products">Explore {department("/",mode)?.label} &rarr;</a>
              </>}
            </div>
          </section>}
          {!loading && !error && !seller && mode==="Fresh" && partners.size > 0 && renderPartnerCards(mode, availableProducts)}
          {!loading && !error && seller && partners.size > 1 && <nav className="shop-partners" aria-label="Partner stores">
            <strong>Partner stores</strong>
            <Link to={directoryLink} aria-current={!seller}>All stores</Link>
            {[...partners].map(([id,name])=><Link key={id} aria-current={seller===id} to={modeLink+"?seller="+encodeURIComponent(id)}>{name}</Link>)}
          </nav>}
          {!loading && !error && groups.size > 0 && (
            <nav className="aisle-picks" id="shop-categories" aria-label="Shop by category">
              {[...groups].map(([name, sample]) => (
                <button key={name} type="button" onClick={() =>
                  selectCategory(sample.category, sample.category !== name ? "group-" + name : "")}>
                  <SafeImage src={sample.image} extras={sample.images} alt="" preset="thumbnail" />
                  <span>{name}</span>
                </button>
              ))}
            </nav>
          )}
        </>}


        {/* MARKETPLACE_COMPACT_V3 */}
        {overview && !loading && !error && filterState.stock!=="out" && deal && (seller || filteredProducts.some(item => item !== deal && item.isOnOffer && !item.packs?.length && getDiscount(item) > 0)) && (
          <section className="marketplace-deals compact-deals" aria-label="Best deals">
            <div className="marketplace-deals-heading">
              <div><span className="marketplace-deal-label">SPECIAL OFFERS</span>
              <h2>Big savings, fresh picks</h2></div>
            </div>
            <div className="compact-deals-grid">
              {filteredProducts.filter(item => (seller || item !== deal) && item.isOnOffer && !item.packs?.length && getDiscount(item)>0).sort((a,b)=>getDiscount(b)-getDiscount(a)).slice(0,6).map(item => (
                <Link className="compact-deal" key={item.id} to={"/product/"+item.id} state={{product:item}}>
                  <SafeImage src={item.image} extras={item.images} alt={item.name}/>
                  <div className="compact-deal-copy"><span className="compact-discount">{getDiscount(item)}% OFF</span><strong>{item.name}</strong><small>{packLabel(item.quantity)}</small><div><b>₹{item.price}</b> <del>₹{item.oldPrice}</del></div><span className="compact-cta">View deal →</span></div>
                </Link>
              ))}
            </div>
          </section>
        )}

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
              <div><h2>{mode === "Kitchen" ? "Feast menu" : mode === "Fresh" ? "Harvest picks" : "Mart picks"}</h2>
                <small aria-live="polite">{filteredProducts.length} {filterState.stock==="out"?"sold out":"in stock"}</small></div>
              <div className="shelf-tools">
                <button type="button" onClick={() => {
                  jumpToShelf("catalog-prices");
                  document.getElementById("catalog-prices")?.focus({preventScroll:true});
                }}>Price list &darr;</button>
                  <label className="sort-choice">
                    <span aria-hidden="true">{{new:"Newest",low:"Price ↑",high:"Price ↓",discount:"Deals"}[sort] || "Sort"}</span>
                    <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12"><path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5"/></svg>
                    {sortControl}
                  </label>
                </div>
            </div>}
          {loading ? (
            <section className="organigo-products-section">
              <div className="section-heading">
                <h2>Loading products</h2>
              </div>

              <div
                className="organigo-product-grid listing-grid"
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

              {overview && !mobile && !sort && filteredProducts.length<=24 && shelves.size>0 && filteredProducts.length>=shelves.size*3 ? [...shelves].map(([name,items])=>{
                const sample=items[0];
                return <ProductShelf key={name}
                  name={["Fruits","Vegetables"].includes(name) ? "Fresh "+name.toLowerCase() : name}
                  seeAll={!seller && items.length > 6 && <button type="button"
                    onClick={()=>selectCategory(sample.category,sample.category!==name?"group-"+name:"")}>
                    See all ({items.length}) &rarr;
                  </button>}>
                  {items.map(renderProductCard)}
                </ProductShelf>;
              }) : filteredProducts.length > 0 ? (
                <div className={storefront ? "organigo-product-grid um-products listing-grid" : "organigo-product-grid"} data-size={filteredProducts.length}>
                  {filteredProducts.slice(0,limit).map(renderProductCard)}
                  {filteredProducts.length>limit && <button className="shop-more" onClick={()=>updateShop({limit:String(limit+24)})}>Show more ({filteredProducts.length-limit} remaining)</button>}
                </div>
              ) : (
                keys.some(k=>filterState[k]) ? <div className="organigo-empty-state"><h3>No items match these filters</h3><button onClick={()=>updateShop(Object.fromEntries(keys.map(k=>[k,""])))}>Clear filters</button></div> :
                overview ? <><section className="shop-availability" aria-live="polite">
                  <div>
                    <h2>{seller ? "No items from this store" : hasArea ? "No items in "+mode+" here yet" : "Where should we deliver?"}</h2>
                    <p>{seller ? "See other stores in your area." : hasArea ? "Try another delivery address or check back later." : "Select your area to see local stock and prices."}</p>
                  </div>
                  {seller ? <Link to={directoryLink}>All stores &rarr;</Link> :
                    <button type="button" onClick={chooseLocation}>{hasArea ? "Change location" : "Choose location"} &rarr;</button>}
                  {hasArea && <button type="button" onClick={()=>{setLoading(true);loadProducts()}}>Refresh stock</button>}
                  {alternatives.map(item=><Link key={item.name} to={item.to} data-dept={item.name}>Shop {item.label} &rarr;</Link>)}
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

        {(overview || browsingMenu) && !loading && !error && (
          <CatalogGuide key={location.pathname + location.search}
            title={overview ? mode : menuTitle}
            products={filteredProducts}
            options={overview ? [] : subcategories}
          />
        )}
        </>}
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
        </>}
      </main>

      <Footer />
    </>
  );
}

export default Home;
