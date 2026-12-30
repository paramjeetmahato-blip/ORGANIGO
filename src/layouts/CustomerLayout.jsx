import "../styles/customer/ShoppingFlow.css";
import { useEffect, useLayoutEffect } from "react";
import API from "../services/api";
import { Navigate, Outlet, useLocation } from "react-router-dom";

import { lazy, useState } from "react";
const Landing = lazy(() => import("../pages/Landing"));

import PermissionGate from "../components/notifications/PermissionGate";
import {refreshDevice} from "../services/webPush";
import {getPublishedWebsiteContent} from "../services/websiteContentApi";
import {getToken,getUser,restoreCustomerSession} from "../utils/auth";
import {isShop, showLanding,loadEntry,shopDestination} from "../utils/entry.mjs";
import Header from "../components/Header";
import ConnectionStatus from "../components/ConnectionStatus";
import BottomNavigation from "../components/BottomNavigation";
import FloatingCart from "../components/FloatingCart";


// Mobile web previews only. Public domains omit the app navigation by default.
const navigationOverride = import.meta.env.VITE_SHOW_TEST_BOTTOM_NAV;
const showTestNavigation = navigationOverride === "true";


const CorporateView=lazy(()=>import("../pages/Landing").then(module=>({default:module.LandingView})));

function RootEntry({location,loginOpen}){
  const [result,setResult]=useState(null);
  const [attempt,retry]=useState(0);
  useEffect(()=>{
    let active=true;
    async function resolve(){
      const page=await loadEntry(getPublishedWebsiteContent);
      if(!active)return;
      if(page.mode==="smart"&&!location.hash&&!shopDestination(location,page.mode,false)){
        try{await restoreCustomerSession();}catch{/* No available session. */}
      }
      if(!active)return;
      let customer=false;
      try{customer=getUser()?.role==="customer"&&Boolean(getToken());}catch{/* Storage blocked. */}
      setResult({...page,to:shopDestination(location,page.mode,customer)});
    }
    void resolve();
    return ()=>{active=false;};
  },[location,attempt]);
  if(!result)return null;
  if(result.to)return <Navigate replace to={result.to}/>;
  return <><CorporateView content={result.content} error={result.error} retry={()=>retry(n=>n+1)}/>
    {!loginOpen&&<PermissionGate landing/>}</>;
}

function CustomerLayout({loginOpen}) {
  const location = useLocation();

  // A previously opted-in browser may reconnect after the same customer logs
  // in, including when login returns to Account rather than the storefront.
  useEffect(()=>{
    const sync=()=>{void refreshDevice()};
    sync();
    const events=["organigoAuthChanged","focus","online"];
    events.forEach(event=>window.addEventListener(event,sync));
    return ()=>events.forEach(event=>window.removeEventListener(event,sync));
  },[]);


  useLayoutEffect(() => {
    const previous = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";
    return () => { window.history.scrollRestoration = previous; };
  }, []);
  useLayoutEffect(() => {
    if (location.hash || location.pathname === "/cart") return;
    window.scrollTo({top:0,left:0,behavior:"instant"});
  }, [location.key,location.pathname,location.hash]);
  const isCartPage = location.pathname === "/cart";



  useEffect(()=>{
    const controller = new AbortController();
    let syncing=false;
    let lastSync=0;

    const sync = async (force=false)=>{
      if(syncing || controller.signal.aborted || navigator.onLine===false ||
          document.visibilityState==="hidden" || (!force && Date.now()-lastSync<30000)) return;
      syncing=true;
      lastSync=Date.now();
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
    const onReturn=()=>sync();
    const onReconnect=()=>sync(true);
    sync(true);
    window.addEventListener("focus",onReturn);
    window.addEventListener("online",onReconnect);
    document.addEventListener("visibilitychange",onReturn);
    return ()=>{
      controller.abort();
      window.removeEventListener("focus",onReturn);
      window.removeEventListener("online",onReconnect);
      document.removeEventListener("visibilitychange",onReturn);
    };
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

  if(showLanding(location))return <RootEntry key={location.key} location={location} loginOpen={loginOpen}/>;
  if (location.pathname === "/welcome" || location.pathname === "/welcome/") return <><Landing />{!loginOpen && <PermissionGate landing/>}</>;

  return (
    <div className={hideBottomNavigation ? "customer-layout" : "customer-layout has-test-nav"}>
      {!hideHeader && (
        <div
          className={`customer-main-header ${
            location.pathname === "/addresses" ? "addresses-page-header" : ""
          }`}
        >
          <Header promptForAddress={!loginOpen && /^\/shop\/?$/i.test(location.pathname)} key={isAccountPage ? "account" : "shop"} />
        </div>
      )}

      <ConnectionStatus />
      <Outlet />
      {!loginOpen && isShop(location.pathname) && <PermissionGate/>}

      {(isShop(location.pathname) ||
     location.pathname.startsWith("/product/")) &&
      <FloatingCart />}

      {!hideBottomNavigation && <BottomNavigation />}
    </div>
  );
}

export default CustomerLayout;