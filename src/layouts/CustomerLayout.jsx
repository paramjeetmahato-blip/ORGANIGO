import "../styles/customer/ShoppingFlow.css";
import { useEffect, useLayoutEffect, useState } from "react";
import API from "../services/api";
import { Outlet, useLocation } from "react-router-dom";

import Landing from "../pages/Landing";
import {getToken} from "../utils/auth";

import {readLocation} from "../utils/customerLocation";
import {isShop, showLanding} from "../utils/entry.mjs";
import Header from "../components/Header";
import BottomNavigation from "../components/BottomNavigation";
import FloatingCart from "../components/FloatingCart";


// Mobile web previews only. Public domains omit the app navigation by default.
const navigationOverride = import.meta.env.VITE_SHOW_TEST_BOTTOM_NAV;
const showTestNavigation = navigationOverride === "true";


/* ORGANIGO V14.4D SMART LOCATION GATEWAY */

let asked = false;

function requestShopLocation() {
  if (asked) return;

  const point = readLocation();

  if (
    Number.isFinite(point?.latitude) &&
    Number.isFinite(point?.longitude)
  ) return;

  asked = true;

  window.dispatchEvent(
    new Event("organigoAutoLocation")
  );
}

function CustomerLayout({loginOpen}) {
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

    if (loginOpen || !isShop(location.pathname)) return;

    if (showLanding(location, seen, Boolean(getToken()))) return;

    const timer = window.setTimeout(
      requestShopLocation,
      500
    );

    return () => window.clearTimeout(timer);

  }, [location, seen, loginOpen]);
  const isCartPage = location.pathname === "/cart";



  useEffect(()=>{
    const controller = new AbortController();
    let syncing=false;

    const sync = async ()=>{
      if(syncing || controller.signal.aborted) return;
      syncing=true;
      try {
        const res = await fetch(API+"/api/delivery-settings",{
          cache:"no-store",
          signal:AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(15000)
          ])
        });
        if (!res.ok) return;
        const {settings:s} = await res.json();
        if (!s || controller.signal.aborted) return;
        const nextSettings=JSON.stringify({
          zones:s.zones||[],
          latitude:s.hubLatitude,
          longitude:s.hubLongitude,
          radius:s.deliveryRadiusKm,
          active:s.isDeliveryActive
        });

        if(localStorage.getItem("organigoDeliverySettings")===nextSettings) return;

        localStorage.setItem("organigoDeliverySettings",nextSettings);
        window.dispatchEvent(new Event("organigoDeliverySettingsUpdated"));
      } catch { /* Keep last settings offline. */ }
      finally { syncing=false; }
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

      {(isShop(location.pathname) ||
     location.pathname.startsWith("/product/")) &&
      <FloatingCart />}

      {!hideBottomNavigation && <BottomNavigation />}
    </div>
  );
}

export default CustomerLayout;