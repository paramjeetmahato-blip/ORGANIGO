import ShopIcon from "../components/ShopIcon";
import { prepPhoto, photoChoices } from "../utils/prepPhotos.mjs";
import { packLabel } from "../utils/packLabel.mjs";
import {useBrand} from "../branding/brand";
import { formatPriceNumber as formatPrice } from "../utils/formatters.mjs";
import { optimizedImage } from "../utils/optimizedImage.mjs";
import { catalogHeaders } from "../utils/deliveryZones";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useLocation } from "react-router-dom";

import API_BASE_URL from "../services/api";
import { useCart } from "../context/CartContext";

import "../styles/customer/ProductDetails.css";
import ProductImageGallery from "../components/ProductImageGallery";

const API_URL = `${API_BASE_URL}/api/products`;

// =====================================
// NORMALIZE PRODUCT DATA
// =====================================

const normalizeProduct = (item) => {
  if (!item) return null;

  return {
    ...item,

    id: String(item._id || item.id || item.name),

    name: item.name || "Fresh Product",

    category: item.category || "Fresh Products",

    image: item.image || item.images?.[0] || "",

    images: [...new Set([
      item.image,
      ...(Array.isArray(item.images) ? item.images : [])
    ].filter(value => typeof value === "string" && value))]
      .slice(0, 4),

    quantity: item.unit || item.quantity || "1 Unit",

    price: Number(item.price ?? 0),

    oldPrice: Number(
      item.originalPrice ?? item.oldPrice ?? 0
    ),

    stock: Number(item.stock ?? 0),

    description: item.description || "",
  };
};

// =====================================
// FORMAT PRICE
// =====================================


// =====================================
// EXTRACT PRODUCTS FROM API RESPONSE
// =====================================

const extractProducts = (data) => {
  if (Array.isArray(data)) return data;

  if (Array.isArray(data?.products)) {
    return data.products;
  }

  if (Array.isArray(data?.data?.products)) {
    return data.data.products;
  }

  if (Array.isArray(data?.data)) {
    return data.data;
  }

  return [];
};

// =====================================
// PRODUCT DETAILS COMPONENT
// =====================================

function ProductDetails() {
  const brand = useBrand();
  const { productId } = useParams();

  const navigate = useNavigate();
  const location = useLocation();

  const {
    cartItems,
    addToCart,
    increaseQuantity,
    decreaseQuantity,
  } = useCart();

  const [listing, setProduct] = useState(null);
  const [choice, setChoice] = useState(location.state?.packId || "");
  const photos = photoChoices(listing);
  const pack=listing?.packs?.find(p=>p.id===choice) || listing?.packs?.[0];
  const product=useMemo(()=>pack ? normalizeProduct({...listing,...pack,image:prepPhoto(listing,pack),_id:pack.id,productId:pack.id,originalPrice:0}) : listing,[listing,pack]);

  const [allProducts, setAllProducts] = useState([]);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");



  const [retryCount, setRetryCount] = useState(0);

  // =====================================
  // LOAD PRODUCT AND SIMILAR PRODUCTS
  // =====================================

  useEffect(() => {
    const controller = new AbortController();

    const routeProduct = normalizeProduct(
      location.state?.product
    );

    const loadProducts = async () => {
      try {
        setLoading(true);
        setError("");


        // Use product passed from Home if available
        if (routeProduct?.id === String(productId)) {
          setProduct(routeProduct);
        } else {
          setProduct(null);
        }

        const headers = catalogHeaders();
        const response = await fetch(Object.keys(headers).length ? API_URL : API_URL + "?browse=chaibasa", {
          method: "GET",
          headers,
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error("Unable to connect to product server.");
        }

        const data = await response.json();

        const products = extractProducts(data);

        const normalizedProducts = products
          .filter((item) => item && item.isActive !== false)
          .map(normalizeProduct);

        setAllProducts(normalizedProducts);

        const foundProduct = normalizedProducts.find(
          (item) => item.id === String(productId)
        );

        if (foundProduct) {
          setProduct(foundProduct);
        } else if (routeProduct?.id === String(productId)) {
          setProduct(routeProduct);
        } else {
          throw new Error("Product not found.");
        }
      } catch (err) {
        if (err.name === "AbortError") return;

        console.error("Product Details Error:", err);

        if (routeProduct?.id === String(productId)) {
          setProduct(routeProduct);
        } else {
          setError(err.message);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    loadProducts();

    return () => {
      controller.abort();
    };
  }, [productId, retryCount, location.state]);

  // =====================================
  // GET CART QUANTITY
  // =====================================

  const getCartQuantity = (productItem) => {
    const cartProduct = cartItems.find(
      (item) => String(item.id) === String(productItem.id)
    );

    return Number(cartProduct?.quantity || 0);
  };

  // =====================================
  // SIMILAR PRODUCTS
  // =====================================

  const similarProducts = useMemo(() => {
    if (!product) return [];

    const currentId = String(productId);

    const currentCategory = String(
      product.category || ""
    )
      .trim()
      .toLowerCase();

    const availableProducts = allProducts.filter((item) => {
      return (
        item.id !== currentId &&
        item.stock > 0
      );
    });

    // Same category products first
    const sameCategory = availableProducts.filter(
      (item) =>
        String(item.category || "")
          .trim()
          .toLowerCase() === currentCategory
    );

    // Other available products as fallback
    const otherProducts = availableProducts.filter(
      (item) =>
        String(item.category || "")
          .trim()
          .toLowerCase() !== currentCategory
    );

    return [...sameCategory, ...otherProducts].slice(0, 8);
  }, [product, allProducts, productId]);

  // =====================================
  // PRODUCT CART QUANTITY
  // =====================================

  const cartQuantity = product
    ? getCartQuantity(product)
    : 0;

  // =====================================
  // PRODUCT CONDITIONS
  // =====================================

  const hasDiscount = product
    ? product.oldPrice > product.price &&
      product.oldPrice > 0
    : false;

  const discount = hasDiscount
    ? Math.round(
        ((product.oldPrice - product.price) /
          product.oldPrice) *
          100
      )
    : 0;

  const outOfStock = product
    ? product.stock <= 0
    : true;

  const maximumQuantityReached = product
    ? cartQuantity >= product.stock
    : false;

  // =====================================
  // MAIN PRODUCT CART ACTIONS
  // =====================================

  const handleAddToCart = () => {
    if (!product || product.stock <= 0) return;

    if (getCartQuantity(product) >= product.stock) return;

    addToCart(product);
  };

  const handleIncrease = () => {
    if (!product) return;

    if (getCartQuantity(product) >= product.stock) return;

    increaseQuantity(product.id);
  };

  const handleDecrease = () => {
    if (!product) return;

    decreaseQuantity(product.id);
  };

  // =====================================
  // SIMILAR PRODUCT CART ACTIONS
  // =====================================

  const handleSimilarAdd = (item) => {
    if(item.packs?.length)return openSimilarProduct(item);
    if (item.stock <= 0) return;

    if (getCartQuantity(item) >= item.stock) return;

    addToCart(item);
  };

  const handleSimilarIncrease = (item) => {
    if (getCartQuantity(item) >= item.stock) return;

    increaseQuantity(item.id);
  };

  const handleSimilarDecrease = (item) => {
    decreaseQuantity(item.id);
  };

  // =====================================
  // OPEN SIMILAR PRODUCT
  // =====================================

  const openSimilarProduct = (item) => {
    navigate(`/product/${item.id}`, {
      state: { product: item },
    });

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  // =====================================
  // LOADING SCREEN
  // =====================================

  if (loading && !product) {
    return (
      <main className="organigo-product-page">
        <div className="product-page-message">
          <span><ShopIcon name="bag"/></span>

          <h2>Loading Fresh Products...</h2>

          <p>
            Please wait while we get the latest details.
          </p>
        </div>
      </main>
    );
  }

  // =====================================
  // PRODUCT NOT FOUND
  // =====================================

  if (!product) {
    return (
      <main className="organigo-product-page">
        <div className="product-page-message">
          <span><ShopIcon name="bag"/></span>

          <h2>Product Not Found</h2>

          <p>
            {error || "This product is currently unavailable."}
          </p>

          <button
            onClick={() =>
              setRetryCount((prev) => prev + 1)
            }
          >
            Try Again
          </button>

          <button
            className="product-message-home"
            onClick={() => navigate("/")}
          >
            Back to Home
          </button>
        </div>
      </main>
    );
  }

  // =====================================
  // RENDER
  // =====================================

  return (
    <main className="organigo-product-page">

      <div className="product-page-container">

        {/* BREADCRUMB */}

        <div className="product-breadcrumb">

          <button onClick={() => navigate("/")}>
            Home
          </button>

          <span>/</span>

          <span>{product.category}</span>

          <span>/</span>

          <strong>{product.name}</strong>

        </div>

        {/* BACK BUTTON */}

        <button
          className="product-back-button"
          onClick={() => navigate(-1)}
        >
          <span><ShopIcon name="back"/></span> Back
        </button>

        {/* =====================================
            MAIN PRODUCT DETAILS
        ===================================== */}

        <div className="product-main-layout">

          {/* PRODUCT IMAGE */}

          <ProductImageGallery
            key={listing.id}
            options={photos}
            onSelect={setChoice}
            product={product}
            discount={hasDiscount ? discount : 0}
          />

          {/* PRODUCT INFORMATION */}

          <div className="product-detail-info">

            <div className="product-category-row">

              <span className="product-detail-category">
                {product.category}
              </span>

              {product.isSpecial && (
                <span className="product-special-badge">
                  SPECIAL
                </span>
              )}

            </div>

            <h1>{product.name}</h1>

            <p className="product-detail-unit">
              {packLabel(product.quantity)}
            </p>

              {pack && <fieldset className="fresh-options">
                <legend>Choose weight &amp; preparation</legend>
                {listing.packs.map(option=><label key={option.id}>
                  <input type="radio" name="pack" checked={pack.id===option.id} onChange={()=>setChoice(option.id)}/>
                  <span>{option.unit.replace("1000 g","1 kg")}</span><strong>₹{formatPrice(option.price)}</strong>
                </label>)}
                {pack.bulkMin>0 && <small>Save ₹{formatPrice(pack.bulkOffPaise/100)} per pack on {pack.bulkMin}+ of this option</small>}
                {pack.minutes>0 && <small>Preparation time {pack.minutes} min</small>}
                {pack.cuttingPaise>0 && <small>Includes ₹{formatPrice(pack.cuttingPaise/100)} {pack.unit.startsWith("Peeled")?"peeling":"cutting"} per pack</small>}
              </fieldset>}

              {/* PRICE */}

            <div className="product-detail-price">

              <strong>
                ₹{formatPrice(product.price)}
              </strong>

              {hasDiscount && (
                <>
                  <del>
                    ₹{formatPrice(product.oldPrice)}
                  </del>

                  <span>
                    Save {discount}%
                  </span>
                </>
              )}

            </div>

            <p className="product-tax-note">
              Inclusive of all applicable taxes
            </p>

            {/* STOCK */}

            <div
              className={`product-stock-status ${
                outOfStock
                  ? "stock-unavailable"
                  : "stock-available"
              }`}
            >
              <span>
                {!outOfStock && <ShopIcon name="check"/>}
              </span>

              {outOfStock
                ? "Currently Out of Stock"
                : product.stock <= 5
                ? `Only ${product.stock} left in stock`
                : "In stock"}
            </div>

            {/* CART ACTIONS */}

            <div className="product-detail-actions">
              <div className="mobile-pack-total" aria-live="polite"><small>{pack ? pack.unit : String(product.quantity).split(" | ")[0]}</small><strong>&#8377;{formatPrice(product.price)}</strong></div>

              {outOfStock ? (

                <button
                  disabled
                  className="product-out-button"
                >
                  Out of Stock
                </button>

              ) : cartQuantity === 0 ? (

                <button
                  className="product-add-cart"
                  onClick={handleAddToCart}
                >
                  Add to cart
                </button>

              ) : (

                <div className="product-detail-quantity">

                  <button
                    onClick={handleDecrease}
                    aria-label="Decrease quantity"
                  >
                    −
                  </button>

                  <strong>{cartQuantity}</strong>

                  <button
                    onClick={handleIncrease}
                    disabled={maximumQuantityReached}
                    aria-label="Increase quantity"
                  >
                    +
                  </button>

                </div>

              )}

              <button
                className="product-go-cart" hidden={!cartItems.length}
                onClick={() => navigate("/cart")}
              >
                View cart
              </button>

            </div>

            {maximumQuantityReached && !outOfStock && (
              <p className="product-max-stock-message">
                You have added all available stock to your cart.
              </p>
            )}

            {/* DELIVERY INFORMATION */}

            <section className="pack-facts">
              <details open>
                <summary>Product details</summary>
                {pack && <p>{product.name} &middot; {pack.unit.replace("1000 g","1 kg")}. {{
                  Whole:"Supplied whole. Wash before use.",
                  Peeled:"Outer skin removed.",
                  Chopped:"Cut into small pieces for quick cooking.",
                  Diced:"Cut into cubes.",
                  Grated:"Finely shredded for salads or cooking.",
                  Sliced:"Cut into slices."
                }[pack.unit.split("/")[0].trim()]}</p>}
                {product.description && !/^Demo listing/i.test(product.description) && <p>{product.description}</p>}
                <dl>
                  {[
                    ["Category",product.category],
                    ["Net quantity",pack ? pack.unit.split("/").at(-1).trim() : packLabel(product.quantity)],
                    ["Preparation",pack?.unit.split("/")[0].trim()],
                    ["Pack price","\u20b9"+formatPrice(product.price)],
                    ["Bulk saving",pack?.bulkMin > 0 && "\u20b9"+formatPrice(pack.bulkOffPaise/100)+" per pack on "+pack.bulkMin+"+"],
                    ["Preparation time",pack?.minutes > 0 && pack.minutes+" min"],
                    ["Included fee",pack?.cuttingPaise > 0 && "\u20b9"+formatPrice(pack.cuttingPaise/100)],
                    ["Shelf life",product.shelfLife],
                    ["Country of origin",product.countryOfOrigin],
                    ["Sold by",product.storeName],
                    [product.licenceType || "Licence",product.licenceNumber]
                  ].filter(([,v])=>v).map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
                </dl>
              </details>
              <details>
                <summary>Delivery &amp; returns</summary>
                <p>Delivery depends on your selected address. Review the final charges in your cart.</p>
                <a href="/about/delivery">Delivery policy</a> &middot; <a href="/about/refund">Returns &amp; refunds</a>
              </details>
            </section>
          </div>

        </div>

        {/* =====================================
            SIMILAR PRODUCTS SECTION
        ===================================== */}

        {similarProducts.length > 0 && (

          <section className="similar-products-section">

            <div className="similar-products-heading">

              <div>
                <span className="similar-section-label">
                  MORE FRESHNESS FOR YOU
                </span>

                <h2>You May Also Like</h2>

                <p>
                  Explore more fresh products from {brand.name}.
                </p>
              </div>

              <span className="similar-product-count">
                {similarProducts.length} Products
              </span>

            </div>

            <div className="similar-products-grid">

              {similarProducts.map((item) => {

                const quantity = getCartQuantity(item);

                const itemHasDiscount =
                  item.oldPrice > item.price &&
                  item.oldPrice > 0;

                const itemDiscount = itemHasDiscount
                  ? Math.round(
                      ((item.oldPrice - item.price) /
                        item.oldPrice) *
                        100
                    )
                  : 0;

                const itemMaxReached =
                  quantity >= item.stock;

                return (

                  <article
                    className="similar-product-card"
                    key={item.id}
                  >

                    {/* PRODUCT IMAGE */}

                    <div
                      className="similar-product-image"
                      onClick={() =>
                        openSimilarProduct(item)
                      }
                      role="button"
                      tabIndex={0}
                      onKeyDown={(event) => {
                        if (
                          event.key === "Enter" ||
                          event.key === " "
                        ) {
                          event.preventDefault();
                          openSimilarProduct(item);
                        }
                      }}
                    >

                      {item.image ? (
                        <img
                          src={optimizedImage(item.image, "card")}
                          decoding="async"
                          alt={item.name}
                          loading="lazy"
                        />
                      ) : (
                        <span>
                          <ShopIcon name="bag"/>
                        </span>
                      )}

                      {itemHasDiscount && (
                        <span className="similar-discount-badge">
                          {itemDiscount}% OFF
                        </span>
                      )}

                    </div>

                    {/* PRODUCT INFORMATION */}

                    <div className="similar-product-info">

                      <span className="similar-product-category">
                        {item.category}
                      </span>

                      <h3
                        onClick={() =>
                          openSimilarProduct(item)
                        }
                      >
                        {item.name}
                      </h3>

                      <p className="similar-product-unit">
                        {item.quantity}
                      </p>

                      <div className="similar-product-price">

                        <strong>
                          ₹{formatPrice(item.price)}
                        </strong>

                        {itemHasDiscount && (
                          <del>
                            ₹{formatPrice(item.oldPrice)}
                          </del>
                        )}

                      </div>

                      {/* ADD / QUANTITY */}

                      <div className="similar-product-cart">

                        {quantity === 0 ? (

                          <button
                            className="similar-add-button"
                            disabled={item.stock <= 0}
                            onClick={() =>
                              handleSimilarAdd(item)
                            }
                          >
                            {item.stock <= 0
                              ? "OUT OF STOCK"
                              : item.packs?.length ? "OPTIONS" : "ADD +"}
                          </button>

                        ) : (

                          <div className="similar-quantity-control">

                            <button
                              onClick={() =>
                                handleSimilarDecrease(item)
                              }
                            >
                              −
                            </button>

                            <strong>{quantity}</strong>

                            <button
                              disabled={itemMaxReached}
                              onClick={() =>
                                handleSimilarIncrease(item)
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
              })}

            </div>

          </section>

        )}

      </div>

    </main>
  );
}

export default ProductDetails;