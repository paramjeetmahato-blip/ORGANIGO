import "../styles/customer/ShoppingFlow.css";
import { useEffect, useLayoutEffect, useState } from "react";
import API from "../services/api";
import { Outlet, useLocation } from "react-router-dom";

import Landing from "../pages/Landing";
import {getToken} from "../utils/auth";
import getAccurateLocation from "../components/Header/getAccurateLocation";
import {readLocation, writeLocation} from "../utils/customerLocation";
import {isShop, showLanding} from "../utils/entry.mjs";
import Header from "../components/Header";
import BottomNavigation from "../components/BottomNavigation";
import Home from "../pages/Home";


// Mobile web previews only. Public domains omit the app navigation by default.
const navigationOverride = import.meta.env.VITE_SHOW_TEST_BOTTOM_NAV;
const showTestNavigation = navigationOverride === "true";

let asked = false;
async function requestShopLocation() {
  if (asked || readLocation() || !navigator.geolocation || !window.isSecureContext) return;
  asked = true;
  const token = getToken();
  try {
    const {latitude, longitude, accuracy} = await getAccurateLocation();
    if ((token && token !== getToken()) || readLocation() ||
        !(isShop(window.location.pathname) || window.location.pathname === "/welcome")) return;
    // Keep automatic GPS in memory only. A saved or manually chosen address wins.
    writeLocation({latitude, longitude, accuracy, name:"Current location", source:"auto-gps"});
    window.dispatchEvent(new Event("organigoLocationUpdated"));
    window.dispatchEvent(new Event("organigoSelectedAddressUpdated"));
  } catch { /* Denial or timeout leaves manual selection and browsing available. */ }
}

function CustomerLayout() {
  const [seen] = useState(() => {
    try { return localStorage.getItem("organigoWelcomeSeen") === "1"; }
    catch { return false; }
  });
  useEffect(() => {
    try { localStorage.setItem("organigoWelcomeSeen", "1"); }
    catch { /* Private browsing may block persistent storage. */ }
  }, []);
  const location = useLocation();
  useLayoutEffect(() => {
    const previous = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";
    return () => { window.history.scrollRestoration = previous; };
  }, []);
  useLayoutEffect(() => {
    if (location.hash || location.pathname === "/cart") return;
    window.scrollTo({top:0,left:0,behavior:"instant"});
  }, [location.key,location.pathname,location.hash]);
  useEffect(() => {
    if (isShop(location.pathname) || location.pathname === "/welcome") requestShopLocation();
  }, [location.pathname]);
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

  if (location.pathname === "/welcome" || showLanding(location,seen,Boolean(getToken()))) return <Landing />;

  // Cart drawer over Home
  if (isCartPage) {
    return (
      <div className="customer-layout is-cart-open">
        {!hideHeader && (
          <div className="customer-main-header">
            <Header key={isAccountPage ? "account" : "shop"} />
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
          <Header key={isAccountPage ? "account" : "shop"} />
        </div>
      )}

      <Outlet />

      {!hideBottomNavigation && <BottomNavigation />}
    </div>
  );
}

export default CustomerLayout;