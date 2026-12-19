
import { formatCustomerOrderDate as formatDate } from "../utils/formatters.mjs";
import { optimizedImage, retryOriginal } from "../utils/optimizedImage.mjs";
import OrderUpdates, { PaymentLine } from "../components/OrderUpdates";
import { useRef } from "react";
import { downloadBill } from "../utils/orderBill";
import SandboxPayment from "../components/SandboxPayment";
import API_BASE_URL from "../services/api";
import { useState, useEffect, useCallback } from "react";
import { getToken, getUser } from "../utils/auth";
import { Link, useNavigate } from "react-router-dom";
import "../styles/customer/MyOrders.css";

const API_URL = `${API_BASE_URL}/api`;

function MyOrders() {

  const navigate = useNavigate();

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [needsLogin,setNeedsLogin]=useState(false);
  const [error, setError] = useState("");
  const [cancelling, setCancelling] = useState("");

  const sequence = useRef(0);
  const inFlight = useRef(false);
  const fetchOrders = useCallback(async (silent = false) => {
    if (silent === true && inFlight.current) return;
    const request = ++sequence.current;
    const token = getToken();
    const user = getUser();

    if (!token || user?.role !== "customer") {
      setNeedsLogin(true);
      setLoading(false);
      setError(
        "Please login with your customer account to view your orders."
      );
      return;
    }

    inFlight.current = true;
    try {
      if (silent !== true) setLoading(true);
      setError("");
      setNeedsLogin(false);

      const response = await fetch(`${API_URL}/orders/my-orders`, {
        signal: AbortSignal.timeout(12000),
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await response.json().catch(()=>({}));
      if (request !== sequence.current) return;

      if (!response.ok) {
        setNeedsLogin([401,403].includes(response.status));
        throw new Error(data.message || "Could not load your orders.");
      }

      if(!Array.isArray(data.orders)) throw new Error("Could not read your orders.");
      setOrders(data.orders);
    } catch (err) {
      if (request !== sequence.current) return;
      setError(err.name==="TimeoutError" || err.name==="TypeError" ? "Could not reach the store. Please try again." : err.message);
    } finally {
      if (request === sequence.current) {
        inFlight.current = false;
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(fetchOrders,0);
    return ()=>clearTimeout(timer);
  }, [fetchOrders]);

  // CANCEL ORDER
  const cancelOrder = async (orderId) => {
    const confirmed = window.confirm(
      "Are you sure you want to cancel this order?"
    );

    if (!confirmed) return;

    const reason =
      window.prompt(
        "Please enter your cancellation reason (optional):"
      ) || "";

    try {
      setCancelling(orderId);

      const token = getToken();

      const response = await fetch(
        `${API_URL}/orders/my-orders/${orderId}/cancel`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ reason }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to cancel order.");
      }

      alert("Your order has been cancelled successfully.");

      await fetchOrders();
    } catch (err) {
      alert(err.message);
    } finally {
      setCancelling("");
    }
  };

  // DATE FORMAT

  // OPEN TRACKING PAGE
  const trackOrder = (order) => {
    if (!order.orderId) {
      alert("Order ID is missing. Please refresh your orders.");
      return;
    }

    navigate(
      `/track-order/${encodeURIComponent(order.orderId)}`
    );
  };

return (
    <>

      <div className="my-orders-page">
        <div className="my-orders-container">
        <OrderUpdates role="Customer" orders={orders} ready={!loading && !error} refresh={fetchOrders} />

          <div className="my-orders-heading">
            <h1>My Orders</h1>

          </div>

          {/* LOADING */}
          {loading && (
            <div className="orders-message">
              <div role="status" className="care-loading">Loading your orders<i/><i/><i/></div>
            </div>
          )}

          {/* ERROR */}
          {!loading && error && (
            <div className="orders-message">
              <p>{error}</p>
              <br />

              <button
                className="order-btn track-btn"
                onClick={() => needsLogin ? navigate("/login",{state:{from:"/account/orders"}}) : fetchOrders()}
              >
                {needsLogin?"Sign in":"Try again"}
              </button>
            </div>
          )}

          {/* EMPTY ORDERS */}
          {!loading && !error && orders.length === 0 && (
            <div className="empty-orders">
              <svg className="orders-art" viewBox="0 0 200 156" aria-hidden="true">
                <circle cx="100" cy="76" r="70" fill="#eff6e8"/>
                <ellipse cx="100" cy="141" rx="68" ry="6" fill="#dae8d7"/>
                <path fill="#378256" d="M105 77Q53 70 51 19q29 4 37 33Q79 22 104 6q17 29 1 71"/>
                <path d="M98 68L67 36m32 30 2-43" stroke="#b8dc92" fill="none" strokeWidth="3"/>
                <rect x="127" y="12" width="23" height="82" rx="12" transform="rotate(24 138 53)" fill="#f7b353"/>
                <path d="M135 28l9 10m-16 5 9 10" stroke="#fff0c9" strokeWidth="4"/>
                <circle cx="70" cy="61" r="20" fill="#ec6747"/>
                <path fill="#184932" d="M69 48q-18-2-15-14 14 2 15 14"/>
                <path fill="#24774b" d="M45 61h110l-9 76H54z"/>
                <path fill="#164931" d="M45 61h19l6 76H54z"/>
                <path d="M82 75v7a21 21 0 0 0 42 0v-7" stroke="#fff9df" strokeWidth="5" strokeLinecap="round" fill="none"/>
              </svg>
              <h2>No orders yet</h2>
              <p>Once you place an order, you can track it here.</p>
              <Link to="/shop" className="shop-btn">
                Start Shopping
              </Link>
            </div>
          )}

          {/* ORDER LIST */}
          {!loading &&
            !error &&
            orders.map((order) => {
              const isCancelled = order.status === "Cancelled";

              const canCancel = order.paymentMethod !== "Cashfree Sandbox" && [
                "Order Placed",
                "Confirmed",
              ].includes(order.status);

              return (
                <div className="order-card" key={order._id}>

                  {/* ORDER HEADER */}
                  <div className="order-top">
                    <div>
                      <div className="order-id">
                        {order.deliveryCount>1 && <div>Delivery {order.deliveryIndex} of {order.deliveryCount} · {order.store?.name}</div>}
                        Order ID: {order.orderId}
                      </div>

                      <div className="order-date">
                        {formatDate(
                          order.orderDate || order.createdAt
                        )}
                      </div>
                    </div>

                    <span
                      className={`order-status ${
                        isCancelled ? "cancelled" : ""
                      }`}
                    >
                      {order.status}
                    </span>
                  </div>

                  <PaymentLine order={order} />
                  {order.paymentMethod==="Cashfree Sandbox" &&
                    <SandboxPayment order={order} refresh={fetchOrders}/>}
                  {/* ORDER PRODUCTS */}
                  <div className="order-products">
                    {(order.items || []).map((item, index) => (
                      <div
                        className="order-product"
                        key={index}
                      >
                        {item.image ? (
                          <img
                            src={optimizedImage(item.image, "thumbnail")}
                          onError={event=>retryOriginal(event,item.image)}
                            loading="lazy"
                            decoding="async"
                            alt={item.name}
                          />
                        ) : (
                          <div
                            style={{
                              width: 55,
                              height: 55,
                              background: "#f0f4f0",
                              borderRadius: 9,
                              display: "grid",
                              placeItems: "center",
                            }}
                          >
                            🥬
                          </div>
                        )}

                        <div>
                          <div className="order-product-name">
                            {item.name}
                          </div>

                          <div className="order-product-info">
                            {item.unit} × {item.quantity}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* ORDER FOOTER */}
                  <div className="order-bottom">
                    <div>
                      <div
                        style={{
                          fontSize: 12,
                          color: "#888",
                        }}
                      >
                        Total Amount
                      </div>

                      <div className="order-total">
                        ₹{Number(order.total || 0).toFixed(2)}
                      </div>
                    </div>

                    <div className="order-actions">

                      <button type="button" className="order-btn track-btn" onClick={()=>downloadBill(order)}>Download bill (PDF)</button>
                      <button
                        className="order-btn track-btn"
                        onClick={() => trackOrder(order)}
                      >
                        📦 Track Order
                      </button>

                      {/* CANCEL ORDER */}
                      {canCancel && (
                        <button
                          className="order-btn cancel-btn"
                          disabled={
                            cancelling === order.orderId
                          }
                          onClick={() =>
                            cancelOrder(order.orderId)
                          }
                        >
                          {cancelling === order.orderId
                            ? "Cancelling..."
                            : "Cancel Order"}
                        </button>
                      )}

                    </div>
                  </div>

                  {/* CANCELLATION REASON */}
                  {isCancelled && order.cancellationReason && (
                    <p
                      style={{
                        color: "#d93636",
                        fontSize: 13,
                        marginTop: 12,
                      }}
                    >
                      Cancellation reason:{" "}
                      {order.cancellationReason}
                    </p>
                  )}

                </div>
              );
            })}

        </div>
      </div>
    </>
  );
}

export default MyOrders;