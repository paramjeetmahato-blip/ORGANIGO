import { useEffect } from "react";
import API from "../services/api";
import { Outlet, useLocation } from "react-router-dom";

import Header from "../components/Header";
import BottomNavigation from "../components/BottomNavigation";
import Home from "../pages/Home";


// Mobile web previews only. Public domains omit the app navigation by default.
const navigationOverride = import.meta.env.VITE_SHOW_TEST_BOTTOM_NAV;
const showTestNavigation = navigationOverride === undefined
  ? import.meta.env.DEV ||
    ["localhost", "127.0.0.1", "[::1]", "organigo-testing.vercel.app"].includes(window.location.hostname)
  : navigationOverride === "true";

function CustomerLayout() {
  const location = useLocation();
  const isCartPage = location.pathname === "/cart";

  useEffect(()=>{
    const controller = new AbortController();
    const sync = async ()=>{
      try {
        const res = await fetch(API+"/api/delivery-settings",{signal:controller.signal});
        if (!res.ok) return;
        const {settings:s} = await res.json();
        if (!s || controller.signal.aborted) return;
        localStorage.setItem("organigoDeliverySettings",JSON.stringify({
          zones:s.zones||[],latitude:s.hubLatitude,longitude:s.hubLongitude,radius:s.deliveryRadiusKm,active:s.isDeliveryActive
        }));
        window.dispatchEvent(new Event("organigoDeliverySettingsUpdated"));
      } catch { /* Keep the last settings offline. The server verifies each delivery. */ }
    };
    sync();
    window.addEventListener("focus",sync);
    return ()=>{ controller.abort();window.removeEventListener("focus",sync); };
  }, []);

  const isAccountPage = location.pathname.startsWith("/account") || ["/my-orders","/addresses","/support"].includes(location.pathname);

  const hideHeader =
    location.pathname.startsWith("/about");

  const hideBottomNavigation =
    !showTestNavigation ||
    location.pathname === "/addresses" ||
    isCartPage ||
    isAccountPage ||
    location.pathname === "/signup" ||
    location.pathname.startsWith("/checkout") ||
    location.pathname.startsWith("/about");

  // Cart drawer over Home
  if (isCartPage) {
    return (
      <div className="customer-layout is-cart-open">
        {!hideHeader && (
          <div className="customer-main-header">
            <Header />
          </div>
        )}

        <div className="customer-home-underlay" aria-hidden="true">
          <Home />
        </div>

        <Outlet />
      </div>
    );
  }

  return (
    <div className={hideBottomNavigation ? "customer-layout" : "customer-layout has-test-nav"}>
      {!hideHeader && (
        <div
          className={`customer-main-header ${
            location.pathname === "/addresses" ? "addresses-page-header" : ""
          }`}
        >
          <Header />
        </div>
      )}

      <Outlet />

      {!hideBottomNavigation && <BottomNavigation />}
    </div>
  );
}

export default CustomerLayout;