import { useEffect, useState } from "react";
import { useCart } from "../context/CartContext";
import "../styles/customer/ConnectionStatus.css";

export default function ConnectionStatus() {
  const { sync, retryCart } = useCart();
  const [offline, setOffline] = useState(() => navigator.onLine === false);

  useEffect(() => {
    const update = () => setOffline(navigator.onLine === false);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  if (!offline && !sync.error) return null;

  return (
    <div className="og-connection-status og-cart-connection" role="status" aria-live="polite">
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v6m0 3v1" strokeLinecap="round" />
      </svg>
      <span>
        {offline ? "You're offline. Check your internet connection." : sync.busy ? "Reconnecting…" : sync.error}
        {offline && sync.error && " Cart changes need to be checked after reconnecting."}
      </span>
      {sync.error && <button type="button" disabled={offline || sync.busy} onClick={retryCart}>Retry</button>}
    </div>
  );
}
