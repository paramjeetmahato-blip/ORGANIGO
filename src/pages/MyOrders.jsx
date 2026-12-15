import { downloadBill } from "../utils/orderBill";
import SandboxPayment from "../components/SandboxPayment";
import API_BASE_URL from "../services/api";
import { useState, useEffect, useCallback } from "react";
import { getToken, getUser } from "../utils/auth";
import { Link, useNavigate } from "react-router-dom";
import "./MyOrders.css";

const API_URL = `${API_BASE_URL}/api`;

function MyOrders() {
  const navigate = useNavigate();

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [cancelling, setCancelling] = useState("");

  const fetchOrders = useCallback(async () => {
    const token = getToken();
    const user = getUser();

    if (!token || user?.role !== "customer") {
      setLoading(false);
      setError(
        "Please login with your customer account to view your orders."
      );
      return;
    }

    try {
      setLoading(true);
      setError("");

      const response = await fetch(`${API_URL}/orders/my-orders`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to fetch orders.");
      }

      setOrders(data.orders || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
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
  const formatDate = (date) => {
    if (!date) return "Date unavailable";

    return new Date(date).toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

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

          <div className="my-orders-heading">
            <h1>My Orders</h1>
            <p>View and track all your ORGANIGO orders.</p>
          </div>

          {/* LOADING */}
          {loading && (
            <div className="orders-message">
              Loading your orders...
            </div>
          )}

          {/* ERROR */}
          {!loading && error && (
            <div className="orders-message">
              <p>{error}</p>
              <br />

              <button
                className="order-btn track-btn"
                onClick={() => navigate("/login")}
              >
                Login as Customer
              </button>
            </div>
          )}

          {/* EMPTY ORDERS */}
          {!loading && !error && orders.length === 0 && (
            <div className="empty-orders">
              <h2>No Orders Yet!</h2>
              <p>Your grocery orders will appear here.</p>

              <Link to="/" className="shop-btn">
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
                            src={item.image}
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