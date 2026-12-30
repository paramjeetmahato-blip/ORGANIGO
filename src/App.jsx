import {Link} from "react-router-dom";

import { isShop } from "./utils/entry.mjs";
import { Component, lazy, Suspense, useSyncExternalStore } from "react";

import {
  BrowserRouter,
  Navigate,
  useLocation,
  Routes,
  Route,
  Outlet,
} from "react-router-dom";

import { CartProvider } from "./context/CartProvider";
import { CheckoutProvider } from "./context/CheckoutContext";

import { getToken, getUser } from "./utils/auth";

import CustomerLayout from "./layouts/CustomerLayout";
import CartDrawer from "./components/CartDrawer";
const Home = lazy(() => import("./pages/Home"));
const OlaView = lazy(() => import("./components/OlaView"));

import "./styles/common/PageLoader.css";

// ==========================================
// LAZY LOADED LAYOUTS
// ==========================================

const AccountLayout = lazy(() =>
  import("./layouts/AccountLayout")
);

const CorporateLayout = lazy(() =>
  import("./corporate/layouts/CorporateLayout")
);

// ==========================================
// ADMIN
// ==========================================

const Admin = lazy(() => import("./admin/pages/Admin"));

const AdminLogin = lazy(() =>
  import("./admin/pages/AdminLogin")
);

// ==========================================
// RIDER
// ==========================================

const RiderDashboard = lazy(() =>
  import("./rider/pages/RiderDashboard")
);

const RiderLogin = lazy(() =>
  import("./rider/pages/RiderLogin")
);

// ==========================================
// CUSTOMER
// ==========================================

const Checkout = lazy(() => import("./pages/Checkout"));
const Cart = lazy(() => import("./pages/Cart"));
const Login = lazy(() => import("./pages/Login"));
const Signup = lazy(() => import("./pages/Signup"));
const MyOrders = lazy(() => import("./pages/MyOrders"));

const OrderTracking = lazy(() =>
  import("./pages/OrderTracking")
);

const Account = lazy(() => import("./pages/Account"));
const About = lazy(() => import("./pages/About"));

const AboutDetails = lazy(() =>
  import("./pages/AboutDetails")
);

const Addresses = lazy(() =>
  import("./pages/Addresses")
);

const ProductDetails = lazy(() =>
  import("./pages/ProductDetails")
);

const HelpSupport = lazy(() =>
  import("./pages/HelpSupport")
);

const AccountPrivacy = lazy(() =>
  import("./pages/AccountPrivacy")
);

// ==========================================
// PAGE LOADER
// ==========================================

function PageLoader() {
  const {pathname}=useLocation();
  if(pathname.startsWith("/account")) return <div className="care-loading" role="status">
    {pathname.endsWith("/orders")?"Loading your orders":"Opening your account"}
    <i/><i/><i/>
  </div>;
  return (
    <div
      className="organigo-page-loader"
      role="status"
      aria-live="polite"
    >
      <div className="organigo-loading-spinner" />
      <p>Loading...</p>
    </div>
  );
}

function LazyOutlet() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Outlet />
    </Suspense>
  );
}

// ==========================================
// RIDER ROUTE GUARD
// ==========================================

function RiderRoute() {
  const location=useLocation();
  if (!getToken() || getUser()?.role !== "rider") {
    return <Navigate to="/rider-login" state={{from:location.pathname}} replace />;
  }

  return <RiderDashboard />;
}

// ==========================================
// APPLICATION ROUTES
// ==========================================

function HomeRedirect() {
  const { search, hash, state } = useLocation();
  return <Navigate to={{ pathname: "/shop", search, hash }} replace state={state} />;
}


/* V145_PERSISTENT_CART */

const cartScreen = window.matchMedia("(min-width: 901px)");

function subscribeCartScreen(update) {
  cartScreen.addEventListener("change", update);
  return () => cartScreen.removeEventListener("change", update);
}

function ApplicationRoutes() {
  const location = useLocation();
  const login = /^\/login\/?$/i.test(location.pathname);
  const origin = location.state?.shopOrigin;
  const cartDesktop = useSyncExternalStore(
    subscribeCartScreen,
    () => cartScreen.matches
  );

  const cartOrigin = location.state?.cartOrigin;

  const cartOverlay = Boolean(
    cartDesktop &&
    location.pathname === "/cart" &&
    typeof cartOrigin?.pathname === "string" &&
    (isShop(cartOrigin.pathname) ||
      cartOrigin.pathname.startsWith("/product/"))
  );

  const loginBackground = login &&
    (typeof origin?.pathname==="string" && (isShop(origin.pathname)||origin.pathname.startsWith("/product/")) ? origin : {pathname:"/shop", search:"", hash:"", state:null, key:"login-shop"});
  const background = cartOverlay ? cartOrigin : loginBackground;

  return <>
            <Routes location={background || location}>
              <Route path="/share-address" element={<Addresses guest/>}/>
              <Route path="/map" element={<OlaView/>}/>
              {["super-admin","store-admin","franchise","partner"].map(role=><Route key={role} path={"/"+role+"/login"} element={<AdminLogin/>}/>)}
              <Route path="/home" element={<HomeRedirect />} />

              {/* ADMIN */}

              {["/admin","/super-admin","/store-admin","/franchise","/partner"].map(path =>
                <Route key={path} path={path+"/*"} element={<Admin />} />)}

              <Route
                path="/admin-login"
                element={<AdminLogin />}
              />

              {/* RIDER */}

              <Route
                path="/rider-login"
                element={<RiderLogin />}
              />

              <Route
                path="/rider/*"
                element={<RiderRoute />}
              />

              {/* CUSTOMER LOGIN */}

              <Route path="/login" element={null} />

              {/* CORPORATE WEBSITE */}

              <Route element={<CorporateLayout />}>
                <Route element={<LazyOutlet />}>
                  <Route path="/about" element={<About />} />

                  <Route
                    path="/about/:section"
                    element={<AboutDetails />}
                  />
                </Route>
              </Route>

              {/* CUSTOMER WEBSITE */}

              <Route element={<CustomerLayout loginOpen={login} />}>
                <Route element={<LazyOutlet />}>

                  {["/", "/welcome", "/shop", "/fresh", "/kitchen", "/mart", "/food", "/market"].map(path =>
                    <Route key={path} path={path} element={<Home />} />
                  )}

                  <Route path="/cart" element={<Cart />} />

                  <Route
                    path="/checkout/*"
                    element={<Checkout />}
                  />

                  <Route
                    path="/signup"
                    element={<Signup />}
                  />

                  {/* CUSTOMER ACCOUNT */}

                  <Route
                    path="/account"
                    element={<AccountLayout />}
                  >
                    <Route element={<LazyOutlet />}>

                      <Route index element={<Account />} />

                      <Route
                        path="orders"
                        element={<MyOrders />}
                      />

                      <Route
                        path="addresses"
                        element={<Addresses />}
                      />

                      <Route
                        path="support"
                        element={<HelpSupport />}
                      />

                      <Route
                        path="privacy"
                        element={<AccountPrivacy />}
                      />

                      <Route
                        path="about"
                        element={<About />}
                      />

                      <Route
                        path="about/:section"
                        element={<AboutDetails />}
                      />

                      <Route
                        path="offers"
                        element={
                          <Navigate replace to="/shop?category=Special%20Offers" />
                        }
                      />

                    </Route>
                  </Route>

                  {/* EXISTING ROUTES */}

                  <Route
                    path="/addresses"
                    element={<Addresses />}
                  />

                  <Route
                    path="/support"
                    element={<HelpSupport />}
                  />

                  <Route
                    path="/account-privacy"
                    element={<AccountPrivacy />}
                  />

                  <Route
                    path="/my-orders"
                    element={<MyOrders />}
                  />

                  <Route
                    path="/track-order/:orderId"
                    element={<OrderTracking />}
                  />

                  <Route
                    path="/product/:productId"
                    element={<ProductDetails />}
                  />

                </Route>
              </Route>

            </Routes>
    {cartOverlay && (
      <CartDrawer>
        <Suspense fallback={<PageLoader />}>
          <Cart drawer />
        </Suspense>
      </CartDrawer>
    )}

    {login && <Suspense fallback={<PageLoader />}><Login overlay={Boolean(background)} /></Suspense>}
  </>;
}

// A missing deployment chunk must not strand a customer on a blank screen.
class CustomerPageBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError(error) {
    if (/^\/(?:admin|super-admin|store-admin|franchise|partner|rider)(?:[/-]|$)/i.test(window.location.pathname)
        && !/preload CSS|dynamically imported module|module script|ChunkLoadError/i.test(String(error))) throw error;
    return { failed: true };
  }

  componentDidCatch(error){
    console.warn("Customer route failed",error instanceof ReferenceError?"reference":"render");
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main role="alert" style={{maxWidth:400, margin:"12vh auto", padding:24}}>
        <h2>This page couldn't load</h2>
        <p>Try opening this page again or return to shopping.</p>
        <button type="button" style={{padding:"12px 18px",background:"#126940",color:"white",border:0,borderRadius:10}}
          onClick={() => this.setState({failed:false})}>Try again</button>
        <Link to="/shop" replace onClick={()=>this.setState({failed:false})} style={{marginLeft:16}}>Back to shop</Link>
      </main>
    );
  }
}

function App() {
  return (
    <BrowserRouter>
      <CartProvider>
        <CheckoutProvider>
          <Suspense fallback={<PageLoader />}>
            <CustomerPageBoundary><ApplicationRoutes /></CustomerPageBoundary>
          </Suspense>
        </CheckoutProvider>
      </CartProvider>
    </BrowserRouter>
  );
}

export default App;
