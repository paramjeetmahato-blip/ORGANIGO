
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

  // V147_ORDER_DASHBOARD

  const [orderFilter,setOrderFilter]=useState("All");
  const [selectedOrderId,setSelectedOrderId]=useState(null);

  const [desktop,setDesktop]=useState(
    ()=>window.matchMedia("(min-width: 901px)").matches
  );

  const dialogRef=useRef(null);

  useEffect(()=>{
    const media=window.matchMedia("(min-width: 901px)");

    const update=()=>{
      setDesktop(media.matches);
      if(!media.matches){
        setSelectedOrderId(null);
        setOrderFilter("All");
      }
    };

    media.addEventListener("change",update);

    return ()=>media.removeEventListener("change",update);
  },[]);

  const selectedOrder=orders.find(
    order=>order._id===selectedOrderId
  );

  const drawerOpen=Boolean(
    desktop && selectedOrder && !needsLogin
  );

  useEffect(()=>{
    if(!drawerOpen)return;

    const dialog=dialogRef.current;
    const previousFocus=document.activeElement;
    const previousOverflow=document.body.style.overflow;

    dialog.showModal();
    document.body.style.overflow="hidden";

    return ()=>{
      if(dialog.open)dialog.close();

      document.body.style.overflow=previousOverflow;

      if(previousFocus?.isConnected){
        previousFocus.focus({preventScroll:true});
      }
    };
  },[drawerOpen]);

  const matchesFilter=(order,filter)=>{
    if(filter==="All")return true;

    if(filter==="Active"){
      return !["Delivered","Cancelled"].includes(order.status);
    }

    return order.status===filter;
  };

  const visibleOrders=orders.filter(
    order=>!desktop || matchesFilter(order,orderFilter)
  );

  const money=value=>Number(value||0).toLocaleString(
    "en-IN",{
      minimumFractionDigits:2,
      maximumFractionDigits:2
    }
  );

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
  {desktop && <p className="v147-orders-subtitle">
    Track, manage and review your purchases.
  </p>}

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

          {desktop && !loading && !error && orders.length>0 && (
    <div className="v147-order-filters"
      role="group" aria-label="Filter orders">

      {["All","Active","Delivered","Cancelled"].map(filter=>(
        <button
          key={filter}
          type="button"
          aria-pressed={orderFilter===filter}
          className={orderFilter===filter?"active":""}
          onClick={()=>setOrderFilter(filter)}
        >
          {filter==="All"?"All orders":filter}
          <span>
            {orders.filter(order=>matchesFilter(order,filter)).length}
          </span>
        </button>
      ))}
    </div>
  )}

  {desktop && !loading && !error &&
    orders.length>0 && visibleOrders.length===0 && (
      <div className="orders-message">
        No orders in this category.
      </div>
  )}

  {/* ORDER LIST */}
          {!loading &&
            !error &&
            visibleOrders.map((order) => {
              const isCancelled = order.status === "Cancelled";

              const canCancel = order.paymentMethod !== "Cashfree Sandbox" && [
                "Order Placed",
                "Confirmed",
              ].includes(order.status);

              if(desktop){
    const items=order.items||[];

    return (
      <article className="v147-order-card" key={order._id}>

        <div className="v147-order-top">

          <div className="v147-order-status-icon"
            data-status={order.status}>

            <svg viewBox="0 0 24 24" fill="none"
              stroke="currentColor" strokeWidth="1.7"
              aria-hidden="true">
              <rect x="4" y="7" width="16" height="14" rx="3"/>
              <path d="M8 7V5a4 4 0 0 1 8 0v2"/>
              <path d="m9 14 2 2 4-4"/>
            </svg>

          </div>

          <div className="v147-order-meta">
            <strong>{order.status}</strong>
            <small>
              {formatDate(order.orderDate||order.createdAt)}
            </small>
            {order.store?.name &&
              <small>{order.store.name}</small>}
            {order.deliveryCount>1 &&
              <small>
                Delivery {order.deliveryIndex} of {order.deliveryCount}
              </small>}
          </div>

          <div className="v147-order-amount">
            <strong>₹{money(order.total)}</strong>
            <small>{order.paymentMethod}</small>
          </div>

        </div>

        <div className="v147-order-bottom">

          <div className="v147-order-products">
            {items.slice(0,4).map((item,i)=>(
              item.image
                ? <img key={i}
                    src={optimizedImage(item.image,"thumbnail")}
                    alt={item.name}
                    loading="lazy"
                    onError={e=>retryOriginal(e,item.image)}/>
                : <span key={i}>{item.name}</span>
            ))}

            {items.length>4 && <b>+{items.length-4}</b>}

            <small>
              {items.length===1
                ? items[0].name
                : items.length+" product lines"}
            </small>
          </div>

          <div className="v147-order-actions">

            <button type="button"
              className="order-btn track-btn"
              onClick={()=>trackOrder(order)}>
              {isCancelled || order.status==="Delivered"
                ?"View order":"Track order"}
            </button>

            <button type="button"
              className="order-btn v147-details-btn"
              onClick={()=>setSelectedOrderId(order._id)}>
              View details
            </button>

          </div>

        </div>

      </article>
    );
  }

  return (
                <article className="receipt" key={order._id}>
                  <details open={canCancel || order.paymentMethod==="Cashfree Sandbox"}>
                    <summary>
                      <span className="receipt-line">
                        <span aria-hidden="true" className={isCancelled?"void":""}>{isCancelled?"×":order.status==="Delivered"?"✓":"…"} </span>
                        <span><strong>{order.status}</strong><small>₹{Number(order.total || 0).toLocaleString("en-IN",{maximumFractionDigits:2})} · {formatDate(order.orderDate || order.createdAt)}</small></span>
                        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
                      </span>
                      <span className="receipt-strip">
                        {(order.items||[]).slice(0,4).map((item,i)=>item.image ?
                          <img key={i} src={optimizedImage(item.image,"thumbnail")} alt={item.name} loading="lazy" onError={e=>retryOriginal(e,item.image)}/> :
                          <span key={i}>{item.name}</span>)}
                        {order.items?.length>4 && <b>+{order.items.length-4}</b>}
                      </span>
                    </summary>
                    <div className="receipt-info">
                      {order.deliveryCount>1 && <div>Delivery {order.deliveryIndex} of {order.deliveryCount} · {order.store?.name}</div>}
                      Order ID: {order.orderId}
                    </div>
                  <PaymentLine order={order} />
                  {order.paymentMethod==="Cashfree Sandbox" &&
                    <SandboxPayment order={order} refresh={fetchOrders}/>}
                  {(order.items||[]).map((item,i)=><div key={i} className="receipt-item"><strong>{item.name}</strong><span>{item.unit} × {item.quantity}</span></div>)}
                  <div>
                    <div className="order-actions">

                      <button type="button" className="order-btn track-btn" onClick={()=>downloadBill(order)}>Download bill (PDF)</button>
                      <button
                        className="order-btn track-btn"
                        onClick={() => trackOrder(order)}
                      >
                        {isCancelled || order.status==="Delivered" ? "View order" : "Track order"}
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

                  </details>
                </article>
              );
            })}

  {drawerOpen && (
    <dialog ref={dialogRef}
      className="v147-order-dialog"
      aria-labelledby="v147-order-dialog-title"
      onCancel={event=>{
        event.preventDefault();
        setSelectedOrderId(null);
      }}
      onClick={event=>{
        if(event.target!==event.currentTarget)return;

        const rect=event.currentTarget.getBoundingClientRect();

        if(event.clientX<rect.left ||
           event.clientX>rect.right ||
           event.clientY<rect.top ||
           event.clientY>rect.bottom){
          setSelectedOrderId(null);
        }
      }}>

      <header className="v147-drawer-header">
        <div>
          <h2 id="v147-order-dialog-title">Order details</h2>
          <small>{selectedOrder.orderId}</small>
        </div>

        <button type="button"
          autoFocus
          aria-label="Close order details"
          onClick={()=>setSelectedOrderId(null)}>
          ×
        </button>
      </header>

      <div className="v147-drawer-body">

        <section className="v147-drawer-status">
          <strong>{selectedOrder.status}</strong>
          <small>
            {formatDate(selectedOrder.orderDate||selectedOrder.createdAt)}
          </small>
          {selectedOrder.store?.name &&
            <small>{selectedOrder.store.name}</small>}
        </section>

        <h3>Order items</h3>

        {(selectedOrder.items||[]).map((item,i)=>(
          <div className="v147-drawer-item" key={i}>

            {item.image && <img
              src={optimizedImage(item.image,"thumbnail")}
              alt={item.name}
              onError={e=>retryOriginal(e,item.image)}/>}

            <div>
              <strong>{item.name}</strong>
              <small>{item.unit} × {item.quantity}</small>
            </div>

          </div>
        ))}

        <h3>Delivery address</h3>

        <div className="v147-address-summary">
          <strong>{selectedOrder.customer?.name}</strong>
          <p>{[
            selectedOrder.customer?.address,
            selectedOrder.customer?.city,
            selectedOrder.customer?.state,
            selectedOrder.customer?.pincode
          ].filter(Boolean).join(", ") || "Address unavailable"}</p>
        </div>

        <h3>Payment information</h3>

        <PaymentLine order={selectedOrder}/>

        {selectedOrder.paymentMethod==="Cashfree Sandbox" &&
          <SandboxPayment order={selectedOrder}
            refresh={fetchOrders}/>}

        <div className="v147-drawer-total">
          <strong>Order total</strong>
          <strong>₹{money(selectedOrder.total)}</strong>
        </div>

        {selectedOrder.status==="Cancelled" &&
          selectedOrder.cancellationReason && (
            <p className="v147-cancel-reason">
              Cancellation reason: {selectedOrder.cancellationReason}
            </p>
        )}

        <div className="v147-drawer-actions">

          <button type="button"
            className="order-btn track-btn"
            onClick={()=>trackOrder(selectedOrder)}>
            View order tracking
          </button>

          <button type="button"
            className="order-btn v147-details-btn"
            onClick={()=>downloadBill(selectedOrder)}>
            Download bill (PDF)
          </button>

          {selectedOrder.paymentMethod!=="Cashfree Sandbox" &&
            ["Order Placed","Confirmed"].includes(selectedOrder.status) && (
              <button type="button"
                className="order-btn cancel-btn"
                disabled={cancelling===selectedOrder.orderId}
                onClick={()=>cancelOrder(selectedOrder.orderId)}>
                {cancelling===selectedOrder.orderId
                  ?"Cancelling...":"Cancel Order"}
              </button>
          )}

        </div>

      </div>
    </dialog>
  )}

        </div>
      </div>
    </>
  );
}

export default MyOrders;