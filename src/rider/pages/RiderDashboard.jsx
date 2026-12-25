import MapAccess from "../../components/MapAccess";
import { formatRiderDate as formatDate } from "../../utils/formatters.mjs";
import OrderUpdates, { PaymentLine } from "../../components/OrderUpdates";
import { useRef } from "react";
import RiderEarnings from "../components/RiderEarnings";
import RiderHelp from "../components/RiderHelp";
import { getToken, getUser, clearSession } from "../../utils/auth";
import NotificationCentre from "../../components/notifications/NotificationCentre";
import {riderPages} from "../../admin/routes.mjs";
import { useNavigate, useLocation, Navigate } from "react-router-dom";
import API_BASE_URL from "../../services/api";
import { useCallback, useEffect, useState } from "react";

import "../../styles/rider/RiderDashboard.css";
import "../../styles/rider/RiderDashboard.mobile.css";
import "../../styles/rider/RiderDashboard.desktop.css";

const API_URL = `${API_BASE_URL}/api`;

function needsCash(order) {
  return ["Cash on Delivery", "COD"].includes(order?.paymentMethod) && order.paymentStatus !== "Paid";
}

function RiderDashboard() {
  const navigate = useNavigate();
  const [declining, setDeclining] = useState("");
  const page=useLocation().pathname.split("/").slice(2).join("/").replace(/\/+$/,"");
  const section=page.split("/")[0]||"dashboard";
  const [profile, setProfile] = useState(null);
  const [riderId, setRiderId] = useState("");
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState("");
  const [dutyBusy, setDutyBusy] = useState(false);
  const filter=page==="orders/history"?"completed":page==="orders/all"?"all":"active";
  const setFilter=tab=>navigate("/rider/orders"+(tab==="active"?"":tab==="completed"?"/history":"/all"));
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [updatingOrder, setUpdatingOrder] = useState("");
  const [error, setError] = useState("");

  // V1481_GPS_LIFECYCLE
  const gpsStopRef = useRef(null);
  const token = getToken();

  const logout = useCallback(() => {
    gpsStopRef.current?.();
    clearSession();
    navigate("/rider-login", { replace: true });
  }, [navigate]);

  const loadProfile = useCallback(async () => {
    setProfileLoading(true);
    setProfileError("");

    try {
      const response = await fetch(
        API_URL + "/riders/me",
        {
          headers: {
            Authorization: "Bearer " + token,
          },
          cache: "no-store",
        }
      );

      if (response.status === 401) {
        logout();
        return;
      }

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to load profile.");
      }

      setProfile(data.profile);
      setRiderId(data.riderId);
    } catch (err) {
      setProfile(null);
      setProfileError(err.message);
    } finally {
      setProfileLoading(false);
    }
  }, [token, logout]);

  useEffect(() => {
    const timer = setTimeout(loadProfile, 0);
    return () => clearTimeout(timer);
  }, [loadProfile]);

  const changeDuty = async () => {
    if (!profile || dutyBusy || profileLoading) return;

    const dutyStatus =
      profile.dutyStatus === "ONLINE" ? "OFFLINE" : "ONLINE";

    setDutyBusy(true);
    setProfileError("");

    try {
      const response = await fetch(
        API_URL + "/riders/me/duty",
        {
          method: "PATCH",
          headers: {
            Authorization: "Bearer " + token,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ dutyStatus }),
        }
      );

      if (response.status === 401) {
        logout();
        return;
      }

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Duty update failed.");
      }

      setProfile(previous => previous ? ({
        ...previous,
        dutyStatus: data.dutyStatus,
      }) : previous);
    } catch (err) {
      setProfileError(err.message);
    } finally {
      setDutyBusy(false);
    }
  };

  const openSection=next=>navigate(next==="dashboard"?"/rider":"/rider/"+next);

  const navigation = [
    ["dashboard", "Home"],
    ["orders", "Orders"],
    ["earnings", "Earnings"],
    ["help", "Help"],
    ["profile", "Profile"],
  ];

  const sequence = useRef(0);
  const inFlight = useRef(false);
  const fetchOrders = useCallback(async (silent = false) => {
    if (silent === true && inFlight.current) return;
    const request = ++sequence.current;
    if (!token) {
      setError("Please login with your rider account.");
      setLoading(false);
      return;
    }

    inFlight.current = true;
    try {
      const response = await fetch(
        `${API_URL}/orders/rider/my-orders`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await response.json();
      if (request !== sequence.current) return;

      if (!response.ok) {
        throw new Error(data.message || "Unable to load orders.");
      }

      setOrders(Array.isArray(data) ? data : data.orders || []);
      setError("");
    } catch (err) {
      if (request !== sequence.current) return;
      setError(err.message);
    } finally {
      if (request === sequence.current) {
        inFlight.current = false;
        setLoading(false);
      }
    }
  }, [token]);

  useEffect(() => {
    const timer = setTimeout(fetchOrders, 0);
    return () => clearTimeout(timer);
  }, [fetchOrders]);

  const updateStatus = async (orderId, status, reason = "") => {
    const assignment = ["ACCEPT","REJECT"].includes(status);
    const order = orders.find(item => item.orderId === orderId);
    const receipt = {};
    if (status === "Delivered" && needsCash(order)) {
      if (!Number.isFinite(order.total) || order.total < 0) {
        alert("Refresh the order to check the amount due.");
        return;
      }
      const amount = order.total.toLocaleString("en-IN",{style:"currency",currency:"INR"});
      if (!window.confirm("Have you received " + amount + " in cash for " + orderId +
          "? Confirm only after collecting the full amount. This records payment and completes delivery.")) return;
      receipt.cashReceived = true;
      receipt.amountPaise = Math.round(order.total * 100);
    }
    try {
      if (status === "Delivered") {
        gpsStopRef.current?.();
        setTrackingOrder("");
        setTrackingMessage(
          "Location sharing stopped for delivery confirmation."
        );
      }

      setUpdatingOrder(orderId);

      const response = await fetch(
        `${API_URL}/orders/rider/${encodeURIComponent(orderId)}/${assignment ? "assignment" : "status"}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(assignment ? {action:status, reason} : {status,...receipt}),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to update order.");
      }

      setDeclining("");
      await fetchOrders();
    } catch (err) {
      alert(err.message);
    } finally {
      setUpdatingOrder("");
    }
  };


  // V1481_AUTO_RIDER_TRACKING
  const [trackingOrder, setTrackingOrder] = useState("");
  const [trackingMessage, setTrackingMessage] = useState("");

  const trackingAllowed = orders.some(order =>
    order.orderId === trackingOrder &&
    order.status === "Out for Delivery" &&
    (!order.riderAssignmentStatus ||
      order.riderAssignmentStatus === "PICKED_UP")
  );

  useEffect(() => {
    if (!trackingOrder || !trackingAllowed || !token) return;

    if (!navigator.geolocation) return;

    let stopped = false;
    let sending = false;
    let lastSent = 0;

    const controller = new AbortController();

    // V1481_GPS_HEARTBEAT
    const sendPosition = async position => {
        if (
          stopped || sending ||
          document.hidden ||
          !navigator.onLine ||
          getToken() !== token
        ) return;

        if (Date.now() - lastSent < 15000) return;

        if (
          !Number.isFinite(position.coords.accuracy) ||
          position.coords.accuracy < 0 ||
          position.coords.accuracy > 100 ||
          !Number.isFinite(position.coords.latitude) ||
          !Number.isFinite(position.coords.longitude) ||
          Math.abs(position.coords.latitude) > 90 ||
          Math.abs(position.coords.longitude) > 180
        ) {
          setTrackingMessage("Waiting for accurate GPS...");
          return;
        }

        sending = true;
        lastSent = Date.now();

        try {
          const response = await fetch(
            API_URL + "/orders/rider/" +
            encodeURIComponent(trackingOrder) + "/location",
            {
              method: "PATCH",
              // V1481_GPS_REQUEST_TIMEOUT
              signal: AbortSignal.any([
                controller.signal,
                AbortSignal.timeout(10000)
              ]),
              headers: {
                "Content-Type": "application/json",
                Authorization: "Bearer " + token
              },
              body: JSON.stringify({
                latitude: position.coords.latitude,
                longitude: position.coords.longitude,
                accuracy: position.coords.accuracy,
                capturedAt: position.timestamp
              })
            }
          );

          if (stopped) return;

          if (response.status === 401) {
            logout();
            return;
          }

          if ([403, 404, 409].includes(response.status)) {
            gpsStopRef.current?.();
            setTrackingOrder("");
            setTrackingMessage("Tracking stopped. Refresh orders.");
            return;
          }

          if (!response.ok) {
            throw new Error("Location update failed.");
          }

          setTrackingMessage("Live location shared");
        } catch {
          if (!stopped) {
            setTrackingMessage("Connection interrupted. Waiting for GPS update.");
          }
        } finally {
          sending = false;
        }
    };

    const handleGpsError = error => {
        if (stopped) return;

        setTrackingMessage(
          error.code === 1
            ? "Location permission denied."
            : "Waiting for GPS signal..."
        );

        if (error.code === 1) {
          gpsStopRef.current?.();
          setTrackingOrder("");
        }
    };

    const gpsOptions = {
      enableHighAccuracy: true,
      maximumAge: 0,
      timeout: 20000
    };

    const watchId = navigator.geolocation.watchPosition(
      sendPosition,
      handleGpsError,
      gpsOptions
    );

    let acquiring = false;

    const heartbeat = window.setInterval(() => {
      if (
        stopped || sending || acquiring ||
        document.visibilityState !== "visible" ||
        Date.now() - lastSent < 15000
      ) return;

      acquiring = true;

      navigator.geolocation.getCurrentPosition(
        position => {
          acquiring = false;
          void sendPosition(position);
        },
        error => {
          acquiring = false;
          handleGpsError(error);
        },
        gpsOptions
      );
    }, 20000);

    const stopTracking = () => {
      stopped = true;
      controller.abort();
      window.clearInterval(heartbeat);
      navigator.geolocation.clearWatch(watchId);
    };

    gpsStopRef.current = stopTracking;

    return () => {
      stopTracking();

      if (gpsStopRef.current === stopTracking) {
        gpsStopRef.current = null;
      }
    };
  }, [trackingOrder, trackingAllowed, token, logout]);

  const shareLocation = orderId => {
    if (!navigator.geolocation || !window.isSecureContext) {
      alert("GPS requires a supported secure browser.");
      return;
    }

    if (trackingOrder === orderId) {
      gpsStopRef.current?.();
      setTrackingOrder("");
      setTrackingMessage("Location sharing stopped.");
      return;
    }

    gpsStopRef.current?.();
    setTrackingMessage("Connecting to GPS...");
    setTrackingOrder(orderId);
  };


  if (loading) {
    return <div style={styles.center}>Loading rider dashboard...</div>;
  }

  if(page && !riderPages.includes(page)) return <Navigate replace to="/rider"/>;
  return (
    <div style={styles.page} className="rider-dashboard">
      <aside className="rd-sidebar">
        <img src="/organigo-final.png" alt="ORGANIGO" />

        <div className="rd-sidebar-label">
          DELIVERY PARTNER
        </div>

        <nav aria-label="Rider navigation">
          {navigation.map(([key, label]) => (
            <button
              type="button"
              key={key}
              aria-current={section === key ? "page" : undefined}
              className={section === key ? "selected" : ""}
              onClick={() => openSection(key)}
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="rd-sidebar-footer">
          <strong>{profile?.userId?.name || "Delivery Partner"}</strong>
          <small>{profile?.branchId?.branchName || "Store unavailable"}</small>

          <button type="button" onClick={logout}>
            Log out
          </button>
        </div>
      </aside>

      <main className="rd-content">
        <OrderUpdates role="Rider" orders={orders} ready={!loading && !error} refresh={fetchOrders} />

      <header style={styles.header} className="rider-header">
        <div>
          <span className="rd-eyebrow">
            ORGANIGO Rider
          </span>
          <h1 style={styles.heading}>
            {navigation.find(([key]) => key === section)?.[1]}
          </h1>
          <p style={styles.subtitle}>Delivery partner</p>
        </div>

        <div className="rd-header-actions">
          {token && getUser()?.role === "rider" && (
            <NotificationCentre audience="rider"/>
          )}
          <button
            className={"rd-duty " +
              (profile?.dutyStatus === "ONLINE" ? "online" : "offline")}
            disabled={
              dutyBusy || profileLoading || !profile ||
              profile.accountStatus !== "ACTIVE"
            }
            onClick={changeDuty}
          >
            {dutyBusy ? "Updating..." :
              profileLoading ? "Loading duty..." :
              !profile ? "Duty unavailable" :
              profile.dutyStatus === "ONLINE" ?
                "Online · Go offline" : "Offline · Go online"}
          </button>

          <button
            style={styles.refreshButton}
            disabled={dutyBusy || profileLoading}
            onClick={() => {
              loadProfile();
              fetchOrders();
            }}
          >
            Refresh
          </button>
        </div>
      </header>

      {trackingMessage && (
        <div role="status" aria-live="polite"
          style={{padding: "12px", marginBottom: "12px",
            background: "#edf5ef", borderRadius: "10px"}}>
          {trackingMessage}
        </div>
      )}

      {profileError && (
        <div style={styles.error} role="alert">
          {profileError}
        </div>
      )}

      {section === "dashboard" && (
        <RiderEarnings
          token={token}
          onUnauthorized={logout}
          compact
          onOpen={() => openSection("earnings")}
        />
      )}

      {section === "earnings" ? (
        <RiderEarnings
          token={token}
          onUnauthorized={logout}
        />
      ) : section === "help" ? (
        <RiderHelp profile={profile} riderId={riderId} />
      ) : section === "profile" ? (
        <section className="rd-profile-card">
          <div className="rd-avatar">
            {profile?.userId?.name?.charAt(0)?.toUpperCase() || "R"}
          </div>

          <h2>{profile?.userId?.name || "Delivery Partner"}</h2>
          <p>{riderId || "Rider ID unavailable"}</p>

          {profileLoading ? (
            <p>Loading profile...</p>
          ) : profile && (
            <div className="rd-profile-grid">
              {[
                ["Mobile Number", profile.userId?.phone],
                ["Assigned Store", profile.branchId?.branchName],
                ["Store Code", profile.branchId?.branchCode],
                ["Vehicle Type", profile.vehicleType],
                ["Vehicle Number", profile.vehicleNumber],
                ["Account Status", profile.accountStatus],
                ["Duty Status", profile.dutyStatus],
                ["Verification", profile.verificationStatus],
                ["Joining Date", profile.joinedAt ?
                  formatDate(profile.joinedAt) : null],
              ].map(([label, value]) => (
                <div key={label}>
                  <small>{label}</small>
                  <strong>{value || "Not available"}</strong>
                </div>
              ))}
            </div>
          )}

          <button className="rd-logout" onClick={logout}>
            Log out
          </button>
        </section>
      ) : (
      <>

      {section === "dashboard" && profile && (
        <section className="rd-welcome">
          <div>
            <small>WELCOME BACK</small>
            <h2>{profile.userId?.name || "Delivery Partner"}</h2>
            <p>{riderId}</p>
          </div>

          <div>
            <small>ASSIGNED STORE</small>
            <h3>{profile.branchId?.branchName || "Unavailable"}</h3>
            <p>{profile.branchId?.branchCode}</p>
          </div>
        </section>
      )}

      {error && <div style={styles.error}>{error}</div>}

      {!error && (
        <div style={styles.summary} className="rider-summary">
          <div style={styles.summaryCard}>
            <h2>{orders.length}</h2>
            <p>Assigned Orders</p>
          </div>

          <div style={styles.summaryCard}>
            <h2>
              {orders.filter((o) => o.status === "Out for Delivery").length}
            </h2>
            <p>On the Way</p>
          </div>

          <div style={styles.summaryCard}>
            <h2>
              {orders.filter((o) => o.status === "Delivered").length}
            </h2>
            <p>Delivered</p>
          </div>
        </div>
      )}

      <nav className="rider-tabs" aria-label="Order filters">
        {["active", "completed", "all"].map(tab => <button key={tab} type="button" aria-pressed={filter === tab} onClick={() => setFilter(tab)}>{tab === "active" ? "Active deliveries" : tab === "completed" ? "History" : "All orders"}</button>)}
      </nav>
      <h2 style={styles.sectionTitle}>My Assigned Orders</h2>

      {!error && !orders.some(order =>
        filter === "all" ||
        (filter === "completed"
          ? ["Delivered", "Cancelled"].includes(order.status)
          : !["Delivered", "Cancelled"].includes(order.status))
      ) && (
        <div style={styles.empty}>
          <h3>{filter === "completed" ?
            "No Delivery History" : "No Orders Found"}</h3>
          <p>New delivery orders will appear here.</p>
        </div>
      )}

      <div style={styles.orderList} className="rider-order-grid">
        {(!error ? orders : []).filter(order => filter === "all" || (filter === "completed" ? ["Delivered", "Cancelled"].includes(order.status) : !["Delivered", "Cancelled"].includes(order.status))).map((order) => {
          const orderId = order.orderId;
          const isUpdating = updatingOrder === orderId;

          return (
            <div style={styles.orderCard} key={orderId}>
              <div style={styles.orderTop}>
                <div>
                  <h3>Order #{order.orderId || String(orderId).slice(-6)}</h3>
                  <p style={styles.date}>
                    {formatDate(order.createdAt)}
                  </p>
                </div>

                <span style={styles.status}>
                  {order.status || "Pending"}
                </span>
              </div>

              <div style={styles.divider} />

              {order.store?.name && <p><strong>Pickup</strong> {order.store.name} {order.store.address}</p>}
              {order.status === "Out for Delivery" && order.customer && <>
                <h4>Customer Details</h4>
                <p>{order.customer.name}</p><p>{order.customer.phone}</p><p>{order.customer.address}</p>
              </>}
              {order.items?.length > 0 && <>
              <h4>Order Items</h4>

              {(order.items || order.orderItems || []).map(
                (item, index) => (
                  <div style={styles.item} key={index}>
                    <span>{item.name}</span>
                    <span>
                      × {item.quantity || item.qty || 1}
                    </span>
                  </div>
                )
              )}

              <div style={styles.divider} />

              </>}
              {order.total != null && <div style={styles.payment}>
                <strong>Total Amount</strong>
                <strong>
                  ₹{order.totalAmount ?? order.total ?? 0}
                </strong>
              </div>}

              <PaymentLine order={order} />

              <div style={styles.actions}>
                {!["Delivered", "Cancelled"].includes(order.status) && Number.isFinite(order.location?.latitude) && Number.isFinite(order.location?.longitude) && (
                  <MapAccess point={order.location} directions className="rider-directions">Get directions</MapAccess>
                )}
                {order.status === "Packed" && order.riderAssignmentStatus === "ASSIGNED" && <>
                  <button style={styles.primaryButton} disabled={isUpdating} onClick={()=>updateStatus(orderId,"ACCEPT")}>Accept pickup</button>
                  <button style={styles.locationButton} disabled={isUpdating} onClick={()=>setDeclining(declining===orderId ? "" : orderId)}>{declining===orderId ? "Cancel" : "Reject"}</button>
                  {declining===orderId && <form onSubmit={event=>{
                    event.preventDefault();
                    const reason = event.currentTarget.elements.reason.value.trim();
                    if (reason) updateStatus(orderId,"REJECT",reason);
                  }}>
                    <label>Reason for rejecting<input required maxLength={300} name="reason" /></label>
                    <button disabled={isUpdating} type="submit">Confirm rejection</button>
                  </form>}
                </>}
                {order.status === "Packed" && order.riderAssignmentStatus === "ACCEPTED" && (
                    <button
                      style={styles.primaryButton}
                      disabled={isUpdating}
                      onClick={() =>
                        updateStatus(orderId, "Out for Delivery")
                      }
                    >
                      {isUpdating ? "Updating..." : "Start Delivery"}
                    </button>
                  )}

                {order.status === "Out for Delivery" && (
                  <>


                    <button
                      style={styles.locationButton}
                      disabled={Boolean(updatingOrder)}
                      onClick={() => shareLocation(orderId)}
                      aria-pressed={trackingOrder === orderId && trackingAllowed}
                    >
                      {trackingOrder === orderId && trackingAllowed ? "Stop Live Tracking" : "Start Live Tracking"}
                    </button>

                    <button
                      style={styles.deliveredButton}
                      disabled={isUpdating}
                      onClick={() =>
                        updateStatus(orderId, "Delivered")
                      }
                    >
                      {isUpdating ? "Updating..." : needsCash(order) ? "Confirm cash & deliver" : "Mark Delivered"}
                    </button>
                  </>
                )}

                {order.status === "Delivered" && (
                  <div style={styles.completed}>
                    ✓ Order Delivered
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
      </>
      )}

      </main>

      <nav className="rd-mobile-nav" aria-label="Mobile rider navigation">
        {navigation.map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-current={section === key ? "page" : undefined}
            className={section === key ? "selected" : ""}
            onClick={() => openSection(key)}
          >
            {label}
          </button>
        ))}
      </nav>
    </div>
  );
}

const styles = {
  page: {
    minHeight: "100vh",
    background: "#f5f7f5",
    padding: "25px",
    fontFamily: "Arial, sans-serif",
    boxSizing: "border-box",
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "15px",
    marginBottom: "25px",
  },
  heading: {
    color: "#16833b",
    margin: 0,
    fontSize: "28px",
  },
  subtitle: {
    color: "#777",
    margin: "6px 0 0",
  },
  refreshButton: {
    padding: "11px 20px",
    border: "none",
    borderRadius: "8px",
    background: "#16833b",
    color: "white",
    cursor: "pointer",
  },
  summary: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
    gap: "15px",
    marginBottom: "30px",
  },
  summaryCard: {
    background: "white",
    padding: "20px",
    borderRadius: "12px",
    textAlign: "center",
    boxShadow: "0 2px 10px rgba(0,0,0,0.05)",
  },
  sectionTitle: {
    color: "#222",
    marginBottom: "18px",
  },
  orderList: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(290px, 1fr))",
    gap: "20px",
  },
  orderCard: {
    background: "white",
    padding: "20px",
    borderRadius: "14px",
    boxShadow: "0 3px 12px rgba(0,0,0,0.06)",
    overflowWrap: "anywhere",
  },
  orderTop: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "10px",
  },
  status: {
    background: "#e7f6eb",
    color: "#16833b",
    padding: "7px 10px",
    borderRadius: "20px",
    fontSize: "12px",
  },
  date: {
    color: "#888",
    fontSize: "12px",
  },
  divider: {
    borderTop: "1px solid #eee",
    margin: "15px 0",
  },
  item: {
    display: "flex",
    justifyContent: "space-between",
    padding: "6px 0",
    fontSize: "14px",
  },
  payment: {
    display: "flex",
    justifyContent: "space-between",
    marginBottom: "12px",
  },
  actions: {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    marginTop: "18px",
  },
  primaryButton: {
    background: "#16833b",
    color: "white",
    border: "none",
    padding: "12px",
    borderRadius: "8px",
    cursor: "pointer",
  },
  locationButton: {
    background: "#2878c8",
    color: "white",
    border: "none",
    padding: "12px",
    borderRadius: "8px",
    cursor: "pointer",
  },
  deliveredButton: {
    background: "#159957",
    color: "white",
    border: "none",
    padding: "12px",
    borderRadius: "8px",
    cursor: "pointer",
  },
  completed: {
    background: "#e7f6eb",
    color: "#16833b",
    padding: "12px",
    borderRadius: "8px",
    textAlign: "center",
    fontWeight: "bold",
  },
  empty: {
    background: "white",
    padding: "35px",
    textAlign: "center",
    borderRadius: "12px",
  },
  error: {
    background: "#ffeaea",
    color: "#b42318",
    padding: "15px",
    borderRadius: "8px",
    marginBottom: "20px",
  },
  center: {
    padding: "50px",
    textAlign: "center",
  },
};

export default RiderDashboard;