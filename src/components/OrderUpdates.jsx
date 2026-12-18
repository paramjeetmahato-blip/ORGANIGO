import React, { useEffect, useState } from "react";
import { changes, paymentLabel } from "../utils/orderEvents.mjs";
import "../styles/common/OrderUpdates.css";

export function PaymentLine({order}) {
  return <div className="og-payment">{order.paymentMethod} · {paymentLabel(order)}</div>;
}

export default function OrderUpdates({orders, role, refresh, ready, interval = 20000}) {
  const [alerts, setAlerts] = useState([]);
  const previous = React.useRef(null);
  useEffect(() => {
    if (!ready) return;
    const next = changes(previous.current, orders, role);
    previous.current = orders;
    if (next.length) queueMicrotask(() => setAlerts(old => [...next, ...old].slice(0, 8)));
  }, [orders, ready, role]);

  useEffect(() => {
    if (!refresh) return;
    let pending = false;
    async function sync() {
      if (document.hidden || pending || !navigator.onLine) return;
      pending = true;
      try { await refresh(true); } finally { pending = false; }
    }
    const timer = setInterval(sync, interval);
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("online", sync);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("online", sync);
    };
  }, [refresh, interval]);

  return <div aria-live="polite">{alerts.length > 0 && <section className="og-alerts">
    <button onClick={() => setAlerts([])}>Dismiss</button>
    <strong>Order updates ({alerts.length})</strong>
    {alerts.map((message,i) => <div key={i}>{message}</div>)}
  </section>}</div>;
}
