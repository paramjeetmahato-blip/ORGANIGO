import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getToken } from "../utils/auth";
import API_BASE_URL from "../services/api";
import { useCart } from "../context/CartContext";
import "../styles/Cart.css";

const DEFAULT_HUB = {
  latitude: 22.5504,
  longitude: 85.8025,
  radius: 10,
  active: true,
};

const ADDRESS_API = `${API_BASE_URL}/api/addresses`;
const ORDER_API = `${API_BASE_URL}/api/orders`;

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

function getDeliverySettings() {
  try {
    const saved = localStorage.getItem("organigoDeliverySettings");

    return saved
      ? { ...DEFAULT_HUB, ...JSON.parse(saved) }
      : DEFAULT_HUB;
  } catch {
    return DEFAULT_HUB;
  }
}

function getCustomerLocation() {
  try {
    const saved = localStorage.getItem("organigoSelectedLocation");
    return saved ? JSON.parse(saved) : null;
  } catch {
    return null;
  }
}

function checkDeliveryAvailability(address = null) {
  const location = address
    ? getAddressLocation(address)
    : getCustomerLocation();

  const settings = getDeliverySettings();

  if (!location) {
    return {
      available: false,
      message: "Please select a delivery address with location.",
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
      message: "Delivery is available at your location.",
    };
  }

  return {
    available: false,
    distance: distance.toFixed(2),
    message: `Your location is ${distance.toFixed(2)} km away. Delivery radius is ${radius} km.`,
  };
}

const formatPrice = (amount) =>
  `₹${Number(amount || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;

function getAddressLocation(address) {
  if (
    !address ||
    address.latitude == null ||
    address.longitude == null
  ) {
    return null;
  }

  const latitude = Number(address.latitude);
  const longitude = Number(address.longitude);

  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    Math.abs(latitude) > 90 ||
    Math.abs(longitude) > 180
  ) {
    return null;
  }

  return {
    latitude,
    longitude,
    name: address.label || "Saved Address",
    fullAddress: getFullAddress(address),
    source: "saved-address",
  };
}

function getFullAddress(address) {
  if (!address) return "";

  return [
    address.houseNo,
    address.floor,
    address.area,
    address.landmark,
    address.city,
    address.state,
    address.pincode,
  ]
    .filter(Boolean)
    .join(", ");
}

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

  /* =========================================
     CHECKOUT STAGES
  ========================================= */

  const [checkoutStep, setCheckoutStep] = useState("cart");

  const [selectedPaymentMethod, setSelectedPaymentMethod] =
    useState("cod");

  const [showAddressDrawer, setShowAddressDrawer] = useState(false);

  /* =========================================
     CART STATES
  ========================================= */

  const [checkoutMessage, setCheckoutMessage] = useState("");

  const [donationSelected, setDonationSelected] = useState(false);

  const [selectedTip, setSelectedTip] = useState(0);

  const [customTip, setCustomTip] = useState("");

  const [showCustomTip, setShowCustomTip] = useState(false);

  /* =========================================
     ADDRESS STATES
  ========================================= */

  const [savedAddresses, setSavedAddresses] = useState([]);

  const [selectedAddress, setSelectedAddress] = useState(null);

  const [addressLoading, setAddressLoading] = useState(true);

  const [addressError, setAddressError] = useState("");

  const [addressSelecting, setAddressSelecting] = useState(false);

  /* =========================================
     ORDER STATES
  ========================================= */

  const [paymentLoading, setPaymentLoading] = useState(false);

  const [delivery, setDelivery] = useState(
    checkDeliveryAvailability
  );

  /* =========================================
     RETURN FROM ADD ADDRESS PAGE
  ========================================= */

  useEffect(() => {
    const returnStep = sessionStorage.getItem(
      "organigoCheckoutReturnStep"
    );

    if (returnStep === "address") {
      sessionStorage.removeItem("organigoCheckoutReturnStep");

      setCheckoutStep("address");
      setShowAddressDrawer(true);
    }
  }, []);

  /* =========================================
     DELIVERY LOCATION REFRESH
  ========================================= */

  useEffect(() => {
    const updateDelivery = () => {
      setDelivery(
        checkDeliveryAvailability(selectedAddress)
      );
    };

    updateDelivery();

    window.addEventListener("focus", updateDelivery);
    window.addEventListener("storage", updateDelivery);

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

      window.removeEventListener(
        "organigoLocationUpdated",
        updateDelivery
      );

      window.removeEventListener(
        "organigoSelectedAddressUpdated",
        updateDelivery
      );
    };
  }, [selectedAddress]);

  /* =========================================
     LOAD SAVED ADDRESSES
  ========================================= */

  useEffect(() => {
    let isMounted = true;

    const loadSavedAddresses = async () => {
      const token = getToken();

      if (!token) {
        if (isMounted) setAddressLoading(false);
        return;
      }

      try {
        const response = await fetch(ADDRESS_API, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            data.message || "Addresses load nahi hue."
          );
        }

        const addresses = data.addresses || [];

        const selected =
          addresses.find(
            (address) =>
              address._id === String(data.selectedAddressId)
          ) ||
          addresses.find((address) => address.isDefault) ||
          addresses[0] ||
          null;

        if (isMounted) {
          setSavedAddresses(addresses);
          setSelectedAddress(selected);
          setAddressError("");
        }
      } catch (error) {
        console.error("Address Loading Error:", error);

        if (isMounted) {
          setAddressError(error.message);
        }
      } finally {
        if (isMounted) {
          setAddressLoading(false);
        }
      }
    };

    loadSavedAddresses();

    return () => {
      isMounted = false;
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
    customTip.trim() === "" ? 0 : Number(customTip);

  const tipAmount = showCustomTip
    ? validCustomTip
    : selectedTip;

  // Backend currently charges only product subtotal.
  const payableTotal = subtotal;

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
        await navigator.clipboard.writeText(shareData.text);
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
     SAVE CART EXTRAS
  ========================================= */

  const saveCartExtras = () => {
    sessionStorage.setItem(
      "organigoCartExtras",
      JSON.stringify({
        donation: donationAmount,
        deliveryTip: tipAmount,
      })
    );
  };

  /* =========================================
     CART -> ADDRESS
  ========================================= */

  const handleCheckout = () => {
    if (cartItems.length === 0) {
      setCheckoutMessage("Your cart is empty.");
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

    saveCartExtras();

    const token = getToken();

    if (!token) {
      navigate("/login", {
        state: {
          from: "/cart",
        },
      });

      return;
    }

    setCheckoutStep("address");
    setShowAddressDrawer(true);
  };

  /* =========================================
     SELECT SAVED ADDRESS
  ========================================= */

  const handleSelectAddress = async (addressId) => {
    const address = savedAddresses.find(
      (item) => item._id === addressId
    );

    if (!address) return;

    const token = getToken();

    if (!token) {
      navigate("/login", {
        state: { from: "/cart" },
      });

      return;
    }

    try {
      setAddressSelecting(true);
      setAddressError("");

      const response = await fetch(
        `${ADDRESS_API}/${addressId}/select`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Address select nahi hua."
        );
      }

      setSelectedAddress(address);

      const addressLocation = getAddressLocation(address);

      if (addressLocation) {
        localStorage.setItem(
          "organigoSelectedLocation",
          JSON.stringify(addressLocation)
        );
      } else {
        localStorage.removeItem("organigoSelectedLocation");
      }

      window.dispatchEvent(
        new Event("organigoLocationUpdated")
      );

      window.dispatchEvent(
        new Event("organigoSelectedAddressUpdated")
      );

      const latestDelivery =
        checkDeliveryAvailability(address);

      setDelivery(latestDelivery);
    } catch (error) {
      console.error("Address Selection Error:", error);
      setAddressError(error.message);
    } finally {
      setAddressSelecting(false);
    }
  };

  /* =========================================
     ADDRESS -> PAYMENT
  ========================================= */

  const handleProceedToPayment = () => {
    if (!selectedAddress) {
      setAddressError("Please select a delivery address.");
      return;
    }

    const latestDelivery =
      checkDeliveryAvailability(selectedAddress);

    setDelivery(latestDelivery);

    if (!latestDelivery.available) {
      setAddressError(latestDelivery.message);
      return;
    }

    setAddressError("");
    setCheckoutStep("payment");
  };

  /* =========================================
     ADD NEW ADDRESS
  ========================================= */

  const handleAddNewAddress = () => {
    sessionStorage.setItem(
      "organigoCheckoutReturnStep",
      "address"
    );

    setShowAddressDrawer(false);

    navigate("/addresses", {
      state: {
        returnToCart: true,
      },
    });
  };

  /* =========================================
     PLACE COD ORDER
  ========================================= */

  const handlePlaceOrder = async () => {
    if (paymentLoading) return;

    if (selectedPaymentMethod !== "cod") {
      setCheckoutMessage(
        "This payment method is coming soon. Please select Cash on Delivery."
      );
      return;
    }

    if (!selectedAddress) {
      setCheckoutStep("address");
      setCheckoutMessage("Please select a delivery address.");
      return;
    }

    const latestDelivery =
      checkDeliveryAvailability(selectedAddress);

    setDelivery(latestDelivery);

    if (!latestDelivery.available) {
      setCheckoutStep("address");
      setCheckoutMessage(latestDelivery.message);
      return;
    }

    const token = getToken();

    if (!token) {
      navigate("/login", {
        state: { from: "/cart" },
      });
      return;
    }

    const addressLocation =
      getAddressLocation(selectedAddress);

    if (!addressLocation) {
      setCheckoutStep("address");
      setCheckoutMessage(
        "Selected address does not have valid map coordinates."
      );
      return;
    }

    const customerPhone = selectedAddress.phone;

    if (!customerPhone) {
      setCheckoutStep("address");
      setCheckoutMessage(
        "Selected address does not have a phone number."
      );
      return;
    }

    const orderItems = cartItems.map((item) => ({
      productId: item.productId || item.id,
      quantity: Number(item.quantity),
    }));

    if (
      orderItems.some(
        (item) =>
          !item.productId ||
          !Number.isInteger(item.quantity) ||
          item.quantity < 1
      )
    ) {
      setCheckoutMessage(
        "Some cart items have invalid product details. Please refresh your cart."
      );
      return;
    }

    const orderPayload = {
      customer: {
        phone: customerPhone,
        address: getFullAddress(selectedAddress),
        city: selectedAddress.city,
        state: selectedAddress.state,
        pincode: selectedAddress.pincode,
      },

      location: {
        latitude: addressLocation.latitude,
        longitude: addressLocation.longitude,
      },

      items: orderItems,

      selectedAddressId: selectedAddress._id,

      deliveryAddressType: "saved",

      paymentMethod: "Cash on Delivery",
    };

    try {
      setPaymentLoading(true);
      setCheckoutMessage("");

      const response = await fetch(ORDER_API, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(orderPayload),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Order place nahi ho paya."
        );
      }

      sessionStorage.removeItem("organigoCartExtras");
      sessionStorage.removeItem("organigoCheckoutReturnStep");

      clearCart();

      setShowAddressDrawer(false);

      navigate("/my-orders", {
        replace: true,
        state: {
          orderPlaced: true,
          order: data.order,
        },
      });
    } catch (error) {
      console.error("Order Placement Error:", error);

      setCheckoutMessage(
        error.message || "Something went wrong. Please try again."
      );
    } finally {
      setPaymentLoading(false);
    }
  };

  /* =========================================
     BACK BUTTON
  ========================================= */

  const handleStageBack = () => {
    setCheckoutMessage("");
    setAddressError("");

    if (checkoutStep === "payment") {
      setCheckoutStep("address");
      return;
    }

    if (checkoutStep === "address") {
      setCheckoutStep("cart");
      setShowAddressDrawer(false);
      return;
    }

    navigate(-1);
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
            <div className="cart-empty-icon">🛒</div>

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
     MAIN UI
  ========================================= */

  return (
    <main className="cart-page">
      <div className="cart-shell">

        {/* HEADER */}

        <header className="cart-topbar">
          <button
            type="button"
            className="cart-back-button"
            onClick={handleStageBack}
            aria-label="Go back"
          >
            ←
          </button>

          <h1>
            {checkoutStep === "cart"
              ? "My Cart"
              : checkoutStep === "address"
              ? "Delivery Address"
              : "Payment"}
          </h1>

          {checkoutStep === "cart" && (
            <button
              type="button"
              className="cart-share-button"
              onClick={handleShare}
            >
              <span>↥</span>
              Share
            </button>
          )}
        </header>

        {/* =====================================
            STAGE 1: CART
        ===================================== */}

        {checkoutStep === "cart" && (
          <div className="cart-layout">

            <section className="cart-main-column">

              <div className="cart-delivery-card">
                <div className="cart-delivery-icon">🚚</div>

                <div className="cart-delivery-copy">
                  <strong>Delivery estimate at checkout</strong>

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
                        <span>{item.icon || "🛒"}</span>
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
                  <span>Items total</span>
                  <strong>{formatPrice(subtotal)}</strong>
                </div>

                <div className="cart-bill-row">
                  <span>Delivery charge</span>
                  <span className="cart-calculated-label">
                    Calculated at checkout
                  </span>
                </div>

                <div className="cart-bill-row">
                  <span>Handling charge</span>
                  <span className="cart-calculated-label">
                    If applicable
                  </span>
                </div>

                <div className="cart-bill-divider" />

                <div className="cart-grand-total">
                  <strong>Payable total</strong>
                  <strong>{formatPrice(payableTotal)}</strong>
                </div>

                <p className="cart-bill-note">
                  Final order amount is calculated by the server.
                </p>
              </section>

              {/* DONATION */}

              <section className="cart-donation-card">
                <div className="cart-donation-icon">
                  🐄 🐃
                </div>

                <div className="cart-donation-copy">
                  <strong>Feed a Cow & Buffalo</strong>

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

              {/* DELIVERY TIP */}

              <section className="cart-tip-card">
                <h2>Tip your delivery partner</h2>

                <p>
                  Your kindness means a lot to your delivery partner.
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
                    >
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
                    Custom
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

              <section className="cart-policy-card">
                <h2>Cancellation Policy</h2>

                <p>
                  Orders may not be cancellable once they
                  are packed for delivery. Refunds, where
                  applicable, follow ORGANIGO&apos;s policy.
                </p>
              </section>

            </section>
          </div>
        )}

        {/* =====================================
            STAGE 2: ADDRESS
        ===================================== */}

        {checkoutStep === "address" && (
          <section className="cart-checkout-stage">

            <div className="cart-stage-heading">
              <h2>Select delivery address</h2>

              <p>
                Choose where you want your order delivered.
              </p>
            </div>

            {addressLoading ? (
              <div className="cart-address-loading">
                Loading your saved addresses...
              </div>
            ) : (
              <>
                {savedAddresses.length > 0 && (
                  <div className="cart-address-list">
                    {savedAddresses.map((address) => {
                      const isSelected =
                        selectedAddress?._id === address._id;

                      return (
                        <button
                          type="button"
                          key={address._id}
                          className={`cart-address-option ${
                            isSelected ? "selected" : ""
                          }`}
                          disabled={addressSelecting}
                          onClick={() =>
                            handleSelectAddress(address._id)
                          }
                        >
                          <span className="cart-address-radio">
                            {isSelected ? "✓" : ""}
                          </span>

                          <span className="cart-address-option-content">
                            <strong>
                              {address.label || "Address"}
                            </strong>

                            <span>
                              {getFullAddress(address)}
                            </span>

                            <small>
                              {address.fullName}
                              {address.phone
                                ? ` • ${address.phone}`
                                : ""}
                            </small>
                          </span>

                          {address.isDefault && (
                            <span className="cart-address-default">
                              DEFAULT
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                <button
                  type="button"
                  className="cart-add-address-button"
                  onClick={handleAddNewAddress}
                >
                  + Add New Address
                </button>
              </>
            )}

            {selectedAddress && (
              <div className="cart-selected-address">
                <strong>
                  Selected: {selectedAddress.label || "Address"}
                </strong>

                <p>{getFullAddress(selectedAddress)}</p>

                <span>
                  {selectedAddress.fullName}
                  {selectedAddress.phone
                    ? ` • ${selectedAddress.phone}`
                    : ""}
                </span>
              </div>
            )}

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
                  : "Delivery Status"}
              </strong>

              <p>{delivery.message}</p>

              {delivery.distance && (
                <span>
                  {delivery.distance} km from delivery hub
                </span>
              )}
            </div>

            {addressError && (
              <p className="cart-address-error" role="alert">
                {addressError}
              </p>
            )}

            {addressSelecting && (
              <p className="cart-address-loading">
                Updating selected address...
              </p>
            )}
          </section>
        )}

        {/* =====================================
            STAGE 3: PAYMENT
        ===================================== */}

        {checkoutStep === "payment" && (
          <section className="cart-checkout-stage">

            <div className="cart-stage-heading">
              <h2>Choose payment method</h2>

              <p>
                Select your preferred payment method.
              </p>
            </div>

            <div className="cart-payment-address">
              <strong>Delivering to</strong>

              <p>
                {selectedAddress?.label || "Address"} —{" "}
                {getFullAddress(selectedAddress)}
              </p>

              <button
                type="button"
                onClick={() => setCheckoutStep("address")}
              >
                Change
              </button>
            </div>

            <div className="cart-payment-methods">

              <button
                type="button"
                className={`cart-payment-option ${
                  selectedPaymentMethod === "upi" ? "selected" : ""
                }`}
                onClick={() => setSelectedPaymentMethod("upi")}
              >
                <span>UPI</span>
                <small>Coming Soon</small>
              </button>

              <button
                type="button"
                className={`cart-payment-option ${
                  selectedPaymentMethod === "card" ? "selected" : ""
                }`}
                onClick={() => setSelectedPaymentMethod("card")}
              >
                <span>Credit / Debit Cards</span>
                <small>Coming Soon</small>
              </button>

              <button
                type="button"
                className={`cart-payment-option ${
                  selectedPaymentMethod === "netbanking" ? "selected" : ""
                }`}
                onClick={() => setSelectedPaymentMethod("netbanking")}
              >
                <span>Net Banking</span>
                <small>Coming Soon</small>
              </button>

              <button
                type="button"
                className={`cart-payment-option ${
                  selectedPaymentMethod === "wallet" ? "selected" : ""
                }`}
                onClick={() => setSelectedPaymentMethod("wallet")}
              >
                <span>Wallets</span>
                <small>Coming Soon</small>
              </button>

              <button
                type="button"
                className={`cart-payment-option ${
                  selectedPaymentMethod === "cod" ? "selected" : ""
                }`}
                onClick={() => {
                  setSelectedPaymentMethod("cod");
                  setCheckoutMessage("");
                }}
              >
                <span>Cash on Delivery</span>
                <small>Pay when your order arrives</small>
              </button>

            </div>

            <div className="cart-payment-summary">
              <div className="cart-bill-row">
                <span>Items ({itemCount})</span>
                <strong>{formatPrice(subtotal)}</strong>
              </div>

              <div className="cart-bill-divider" />

              <div className="cart-grand-total">
                <strong>Payable total</strong>
                <strong>{formatPrice(payableTotal)}</strong>
              </div>
            </div>

            {checkoutMessage && (
              <p className="cart-checkout-error" role="alert">
                {checkoutMessage}
              </p>
            )}
          </section>
        )}

        {checkoutMessage && checkoutStep !== "payment" && (
          <p className="cart-checkout-error" role="alert">
            {checkoutMessage}
          </p>
        )}

      </div>

      {/* =====================================
          SINGLE STICKY BOTTOM ACTION
      ===================================== */}

      <div className="cart-sticky-checkout">

        <div className="cart-sticky-total">
          <strong>{formatPrice(payableTotal)}</strong>
          <span>
            {checkoutStep === "cart"
              ? "TOTAL"
              : checkoutStep === "address"
              ? "ORDER TOTAL"
              : "TO PAY"}
          </span>
        </div>

        {checkoutStep === "cart" && (
          <button
            type="button"
            className="cart-proceed-button"
            onClick={handleCheckout}
          >
            Proceed <span>›</span>
          </button>
        )}

        {checkoutStep === "address" && (
          <button
            type="button"
            className="cart-proceed-button"
            onClick={handleProceedToPayment}
            disabled={
              !selectedAddress ||
              addressLoading ||
              addressSelecting
            }
          >
            Proceed to Pay <span>›</span>
          </button>
        )}

        {checkoutStep === "payment" && (
          <button
            type="button"
            className="cart-proceed-button"
            onClick={handlePlaceOrder}
            disabled={paymentLoading}
          >
            {paymentLoading
              ? "Placing Order..."
              : "Place Order"}
            {!paymentLoading && <span>›</span>}
          </button>
        )}

      </div>
    </main>
  );
}

export default Cart;