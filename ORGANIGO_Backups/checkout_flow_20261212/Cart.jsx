import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getToken } from "../utils/auth";
import { useCart } from "../context/CartContext";
import "../styles/Cart.css";

/* =========================================
   ORGANIGO DELIVERY CONFIGURATION
========================================= */

const DEFAULT_HUB = {
  latitude: 22.5504,
  longitude: 85.8025,
  radius: 10,
  active: true,
};

/* =========================================
   DISTANCE CALCULATION
========================================= */

function getDistanceKm(lat1, lon1, lat2, lon2) {
  const toRad = (value) => (value * Math.PI) / 180;

  const earthRadius = 6371;

  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) ** 2;

  return (
    earthRadius *
    2 *
    Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  );
}

/* =========================================
   GET DELIVERY SETTINGS
========================================= */

function getDeliverySettings() {
  try {
    const saved = localStorage.getItem(
      "organigoDeliverySettings"
    );

    if (!saved) return DEFAULT_HUB;

    return {
      ...DEFAULT_HUB,
      ...JSON.parse(saved),
    };
  } catch {
    return DEFAULT_HUB;
  }
}

/* =========================================
   GET CUSTOMER LOCATION
========================================= */

function getCustomerLocation() {
  try {
    const saved = localStorage.getItem(
      "organigoSelectedLocation"
    );

    return saved ? JSON.parse(saved) : null;
  } catch {
    return null;
  }
}

/* =========================================
   DELIVERY AVAILABILITY
========================================= */

function checkDeliveryAvailability() {
  const location = getCustomerLocation();
  const settings = getDeliverySettings();

  if (!location) {
    return {
      available: false,
      message: "Please select your delivery location first.",
    };
  }

  if (!settings.active) {
    return {
      available: false,
      message: "ORGANIGO delivery is currently unavailable.",
    };
  }

  const customerLat = Number(location.latitude);
  const customerLon = Number(location.longitude);

  const hubLat = Number(settings.latitude);
  const hubLon = Number(settings.longitude);

  const radius = Number(settings.radius);

  const coordinates = [
    customerLat,
    customerLon,
    hubLat,
    hubLon,
    radius,
  ];

  if (
    !coordinates.every(Number.isFinite) ||
    radius <= 0 ||
    Math.abs(customerLat) > 90 ||
    Math.abs(customerLon) > 180 ||
    Math.abs(hubLat) > 90 ||
    Math.abs(hubLon) > 180
  ) {
    return {
      available: false,
      message: "Invalid delivery location. Please select again.",
    };
  }

  const distance = getDistanceKm(
    hubLat,
    hubLon,
    customerLat,
    customerLon
  );

  if (distance <= radius) {
    return {
      available: true,
      distance: distance.toFixed(2),
      message: "Great! Delivery is available at your location.",
    };
  }

  return {
    available: false,
    distance: distance.toFixed(2),
    message: `Your location is ${distance.toFixed(2)} km away. Delivery radius is ${radius} km.`,
  };
}

/* =========================================
   PRICE FORMAT
========================================= */

const formatPrice = (amount) =>
  `₹${Number(amount || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;

/* =========================================
   MAIN CART COMPONENT
========================================= */

function Cart() {
  const navigate = useNavigate();

  const {
    cartItems,
    increaseQuantity,
    decreaseQuantity,
    removeFromCart,
    clearCart,
    cartTotal,
  } = useCart();

  /* STATES */

  const [delivery, setDelivery] = useState(
    checkDeliveryAvailability
  );

  const [checkoutMessage, setCheckoutMessage] = useState("");

  const [donationSelected, setDonationSelected] = useState(false);

  const [selectedTip, setSelectedTip] = useState(0);

  const [customTip, setCustomTip] = useState("");

  const [showCustomTip, setShowCustomTip] = useState(false);

  /* =========================================
     DELIVERY LOCATION REFRESH
  ========================================= */

  useEffect(() => {
    const updateDelivery = () => {
      setDelivery(checkDeliveryAvailability());
      setCheckoutMessage("");
    };

    updateDelivery();

    window.addEventListener("focus", updateDelivery);

    window.addEventListener("storage", updateDelivery);

    window.addEventListener("pageshow", updateDelivery);

    window.addEventListener(
      "organigoLocationUpdated",
      updateDelivery
    );

    window.addEventListener(
      "organigoSelectedAddressUpdated",
      updateDelivery
    );

    return () => {
      window.removeEventListener("focus", updateDelivery);

      window.removeEventListener("storage", updateDelivery);

      window.removeEventListener("pageshow", updateDelivery);

      window.removeEventListener(
        "organigoLocationUpdated",
        updateDelivery
      );

      window.removeEventListener(
        "organigoSelectedAddressUpdated",
        updateDelivery
      );
    };
  }, []);

  /* =========================================
     CART CALCULATIONS
  ========================================= */

  const itemCount = cartItems.reduce(
    (total, item) =>
      total + Number(item.quantity || 0),
    0
  );

  const subtotal = Number(cartTotal || 0);

  const donationAmount = donationSelected ? 1 : 0;

  const validCustomTip =
    customTip.trim() === ""
      ? 0
      : Number(customTip);

  const tipAmount = showCustomTip
    ? validCustomTip
    : selectedTip;

  const estimatedTotal =
    subtotal + donationAmount + tipAmount;

  /* =========================================
     SHARE CART
  ========================================= */

  const handleShare = async () => {
    const shareData = {
      title: "ORGANIGO Cart",
      text: `My ORGANIGO cart has ${itemCount} items worth ${formatPrice(subtotal)}.`,
      url: window.location.href,
    };

    try {
      if (navigator.share) {
        await navigator.share(shareData);
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(
          shareData.text
        );

        window.alert("Cart details copied!");
      } else {
        window.alert(shareData.text);
      }
    } catch (error) {
      if (error.name !== "AbortError") {
        console.error(error);
      }
    }
  };

  /* =========================================
     TIP SELECTION
  ========================================= */

  const handleTipSelect = (amount) => {
    setShowCustomTip(false);
    setCustomTip("");

    setSelectedTip((current) =>
      current === amount ? 0 : amount
    );
  };

  /* =========================================
     PROCEED TO CHECKOUT
  ========================================= */

  const handleCheckout = () => {
    const latestDelivery = checkDeliveryAvailability();

    setDelivery(latestDelivery);

    if (cartItems.length === 0) {
      setCheckoutMessage("Your cart is empty.");
      return;
    }

    if (!latestDelivery.available) {
      setCheckoutMessage(latestDelivery.message);
      return;
    }

    if (
      showCustomTip &&
      (
        !Number.isFinite(validCustomTip) ||
        validCustomTip < 0
      )
    ) {
      setCheckoutMessage("Please enter a valid tip amount.");
      return;
    }

    setCheckoutMessage("");

    const cartExtras = {
      donation: donationAmount,
      deliveryTip: tipAmount,
    };

    sessionStorage.setItem(
      "organigoCartExtras",
      JSON.stringify(cartExtras)
    );

    const token = getToken();

    if (token) {
      navigate("/checkout", {
        state: { cartExtras },
      });
    } else {
      navigate("/login", {
        state: {
          from: "/checkout",
          cartExtras,
        },
      });
    }
  };

  /* =========================================
     EMPTY CART
  ========================================= */

  if (cartItems.length === 0) {
    return (
      <main className="cart-page">

        <div className="cart-shell cart-empty-shell">

          <header className="cart-topbar">

            <button
              type="button"
              className="cart-back-button"
              onClick={() => navigate("/")}
            >
              ←
            </button>

            <h1>My Cart</h1>

          </header>

          <section className="cart-empty-state">

            <div className="cart-empty-icon">
              🛒
            </div>

            <h1>Your cart is empty</h1>

            <p>
              Fresh fruits, vegetables and daily essentials
              are waiting for you.
            </p>

            <button
              type="button"
              className="cart-primary-button"
              onClick={() => navigate("/")}
            >
              Continue Shopping
            </button>

          </section>

        </div>

      </main>
    );
  }

  /* =========================================
     MAIN CART UI
  ========================================= */

  return (
    <main className="cart-page">

      <div className="cart-shell">

        {/* HEADER */}

        <header className="cart-topbar">

          <button
            type="button"
            className="cart-back-button"
            onClick={() => navigate(-1)}
            aria-label="Go back"
          >
            ←
          </button>

          <h1>My Cart</h1>

          <button
            type="button"
            className="cart-share-button"
            onClick={handleShare}
          >
            <span>↥</span>
            Share
          </button>

        </header>

        <div className="cart-layout">

          <section className="cart-main-column">

            {/* DELIVERY ESTIMATE */}

            <div className="cart-delivery-card">

              <div className="cart-delivery-icon">
                🚚
              </div>

              <div className="cart-delivery-copy">

                <strong>
                  Delivery estimate at checkout
                </strong>

                <span>
                  Shipment of {itemCount}{" "}
                  {itemCount === 1 ? "item" : "items"}
                </span>

              </div>

              <span className="cart-delivery-tag">
                ORGANIGO
              </span>

            </div>

            {/* PRODUCTS */}

            <section className="cart-products-card">

              {cartItems.map((item) => (

                <article
                  className="cart-item"
                  key={item.id}
                >

                  <div className="cart-product-image">

                    {item.image ? (
                      <img
                        src={item.image}
                        alt={item.name}
                      />
                    ) : (
                      <span>
                        {item.icon || "🛒"}
                      </span>
                    )}

                  </div>

                  <div className="cart-product-details">

                    <h2>{item.name}</h2>

                    <p className="cart-product-weight">
                      {item.weight || "Available"}
                    </p>

                    <strong className="cart-product-price">
                      {formatPrice(item.price)}
                    </strong>

                    <span className="cart-item-line-total">
                      Item total:{" "}
                      {formatPrice(
                        Number(item.price) *
                        Number(item.quantity)
                      )}
                    </span>

                    <button
                      type="button"
                      className="cart-remove-button"
                      onClick={() => removeFromCart(item.id)}
                    >
                      Remove
                    </button>

                  </div>

                  <div className="cart-quantity-control">

                    <button
                      type="button"
                      onClick={() => decreaseQuantity(item.id)}
                      aria-label="Decrease quantity"
                    >
                      −
                    </button>

                    <span>{item.quantity}</span>

                    <button
                      type="button"
                      onClick={() => increaseQuantity(item.id)}
                      aria-label="Increase quantity"
                    >
                      +
                    </button>

                  </div>

                </article>

              ))}

            </section>

            {/* BILL DETAILS */}

            <section className="cart-bill-card">

              <h2>Bill details</h2>

              <div className="cart-bill-row">
                <span>▤ Items total</span>
                <strong>{formatPrice(subtotal)}</strong>
              </div>

              <div className="cart-bill-row">
                <span>♧ Delivery charge</span>
                <span className="cart-calculated-label">
                  Calculated at checkout
                </span>
              </div>

              <div className="cart-bill-row">
                <span>▣ Handling charge</span>
                <span className="cart-calculated-label">
                  If applicable
                </span>
              </div>

              {donationAmount > 0 && (
                <div className="cart-bill-row cart-extra-row">
                  <span>Animal feeding donation</span>
                  <strong>{formatPrice(donationAmount)}</strong>
                </div>
              )}

              {tipAmount > 0 && (
                <div className="cart-bill-row cart-extra-row">
                  <span>Delivery partner tip</span>
                  <strong>{formatPrice(tipAmount)}</strong>
                </div>
              )}

              <div className="cart-bill-divider" />

              <div className="cart-grand-total">
                <strong>Grand total*</strong>
                <strong>{formatPrice(estimatedTotal)}</strong>
              </div>

              <p className="cart-bill-note">
                *Delivery and handling charges, if any,
                are confirmed at checkout.
              </p>

            </section>

            {/* COW AND BUFFALO FEEDING */}

            <section className="cart-donation-card">

              <div className="cart-donation-icon">
                🐄 🐃
              </div>

              <div className="cart-donation-copy">

                <strong>
                  Feed a Cow & Buffalo ❤️
                </strong>

                <p>
                  Support animal feeding with fresh fodder
                  and nutritious food.
                </p>

              </div>

              <strong className="cart-donation-amount">
                ₹1
              </strong>

              <input
                type="checkbox"
                checked={donationSelected}
                onChange={(event) =>
                  setDonationSelected(event.target.checked)
                }
                aria-label="Donate one rupee for animal feeding"
              />

            </section>

            {/* DELIVERY PARTNER TIP */}

            <section className="cart-tip-card">

              <h2>Tip your delivery partner</h2>

              <p>
                Your kindness means a lot! Your tip is
                intended for your delivery partner.
              </p>

              <div className="cart-tip-options">

                {[20, 30, 50].map((amount) => (

                  <button
                    type="button"
                    key={amount}
                    className={
                      selectedTip === amount && !showCustomTip
                        ? "selected"
                        : ""
                    }
                    onClick={() => handleTipSelect(amount)}
                    aria-pressed={selectedTip === amount}
                  >
                    {amount === 20
                      ? "✌️"
                      : amount === 30
                      ? "💌"
                      : "❤️"}{" "}
                    ₹{amount}
                  </button>

                ))}

                <button
                  type="button"
                  className={showCustomTip ? "selected" : ""}
                  onClick={() => {
                    setShowCustomTip(true);
                    setSelectedTip(0);
                  }}
                >
                  👏 Custom
                </button>

              </div>

              {showCustomTip && (

                <label className="cart-custom-tip">

                  Enter tip amount (₹)

                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={customTip}
                    onChange={(event) =>
                      setCustomTip(event.target.value)
                    }
                    placeholder="Enter amount"
                  />

                </label>

              )}

            </section>

            {/* CANCELLATION POLICY */}

            <section className="cart-policy-card">

              <h2>Cancellation Policy</h2>

              <p>
                Orders may not be cancellable once they
                are packed for delivery. If an unexpected
                delay occurs, a refund will be provided
                where applicable under ORGANIGO&apos;s policy.
              </p>

            </section>

          </section>

          {/* RIGHT SIDEBAR */}

          <aside className="cart-side-column">

            <section className="cart-side-summary">

              <h2>Order summary</h2>

              <div className="cart-bill-row">
                <span>Items ({itemCount})</span>
                <strong>{formatPrice(subtotal)}</strong>
              </div>

              <div className="cart-bill-row">
                <span>Delivery</span>
                <span className="cart-calculated-label">
                  At checkout
                </span>
              </div>

              <div className="cart-bill-divider" />

              <div className="cart-grand-total">
                <strong>Total</strong>
                <strong>{formatPrice(estimatedTotal)}</strong>
              </div>

              <p className="cart-side-note">
                Final delivery charges are shown before
                order confirmation.
              </p>

              <button
                type="button"
                className="cart-clear-button"
                onClick={clearCart}
              >
                Clear Cart
              </button>

            </section>

            {/* DELIVERY STATUS */}

            <div
              className={`cart-delivery-status ${
                delivery.available
                  ? "is-available"
                  : "is-unavailable"
              }`}
            >

              <strong>
                {delivery.available
                  ? "✓ Delivery Available"
                  : "Delivery Location Needed"}
              </strong>

              <p>{delivery.message}</p>

              {delivery.distance && (
                <span>
                  {delivery.distance} km from delivery hub
                </span>
              )}

            </div>

            {checkoutMessage && (
              <p className="cart-checkout-error" role="alert">
                {checkoutMessage}
              </p>
            )}

          </aside>

        </div>

      </div>

      {/* FIXED BOTTOM CHECKOUT */}

      <div className="cart-sticky-checkout">

        <div className="cart-sticky-total">

          <strong>{formatPrice(estimatedTotal)}</strong>

          <span>TOTAL</span>

        </div>

        <button
          type="button"
          className="cart-proceed-button"
          onClick={handleCheckout}
        >
          Proceed <span>›</span>
        </button>

      </div>

    </main>
  );
}

export default Cart;