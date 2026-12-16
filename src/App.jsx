import {
  BrowserRouter,
  Routes,
  Route,
} from "react-router-dom";

import { CartProvider } from "./context/CartProvider";
import { CheckoutProvider } from "./context/CheckoutContext";

import CustomerLayout from "./layouts/CustomerLayout";
import AccountLayout from "./layouts/AccountLayout";
import CorporateLayout from "./corporate/layouts/CorporateLayout";

import Admin from "./pages/Admin";
import AdminLogin from "./pages/AdminLogin";
import Checkout from "./pages/Checkout";
import Cart from "./pages/Cart";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import MyOrders from "./pages/MyOrders";
import OrderTracking from "./pages/OrderTracking";
import RiderDashboard from "./pages/RiderDashboard";
import RiderLogin from "./pages/RiderLogin";
import { Navigate } from "react-router-dom";
import { getToken, getUser } from "./utils/auth";
import Account from "./pages/Account";
import About from "./pages/About";
import AboutDetails from "./pages/AboutDetails";
import Addresses from "./pages/Addresses";
import ProductDetails from "./pages/ProductDetails";
import Home from "./pages/Home";
import HelpSupport from "./pages/HelpSupport";
import AccountPrivacy from "./pages/AccountPrivacy";

function App() {
  return (
    <BrowserRouter>
      <CartProvider>
        <CheckoutProvider>
          <Routes>
            {/* ADMIN */}
            <Route path="/admin" element={<Admin />} />
            <Route path="/admin-login" element={<AdminLogin />} />

            {/* RIDER */}
            <Route path="/rider-login" element={<RiderLogin />} />

            <Route
              path="/rider"
              element={
                getToken() && getUser()?.role === "rider"
                  ? <RiderDashboard />
                  : <Navigate to="/rider-login" replace />
              }
            />

            {/* LOGIN */}
            <Route path="/login" element={<Login />} />
            {/* =================================
    ORGANIGO CORPORATE WEBSITE
================================= */}

<Route element={<CorporateLayout />}>

  <Route
    path="/about"
    element={<About />}
  />

  <Route
    path="/about/:section"
    element={<AboutDetails />}
  />

</Route>

            {/* CUSTOMER LAYOUT */}
            <Route element={<CustomerLayout />}>
              <Route path="/" element={<Home />} />

              {/* Cart */}
             <Route path="/cart" element={<Cart />} />

              <Route path="/checkout/*" element={<Checkout />} />
              <Route path="/signup" element={<Signup />} />

              {/* ACCOUNT */}
              <Route path="/account" element={<AccountLayout />}>
                <Route index element={<Account />} />
                <Route path="orders" element={<MyOrders />} />
                <Route path="addresses" element={<Addresses />} />
                <Route path="support" element={<HelpSupport />} />
                <Route path="privacy" element={<AccountPrivacy />} />
                <Route path="about" element={<About />} />
                <Route path="about/:section" element={<AboutDetails />} />

                <Route
                  path="offers"
                  element={
                    <div className="organigo-account-placeholder">
                      <h1>Offers & Coupons</h1>
                      <p>Exciting offers are coming soon to ORGANIGO.</p>
                    </div>
                  }
                />
              </Route>

              {/* LEGACY ROUTES */}
              <Route path="/addresses" element={<Addresses />} />
              <Route path="/support" element={<HelpSupport />} />
              <Route path="/account-privacy" element={<AccountPrivacy />} />
             
              <Route path="/my-orders" element={<MyOrders />} />

              <Route
                path="/track-order/:orderId"
                element={<OrderTracking />}
              />

              <Route
                path="/product/:productId"
                element={<ProductDetails />}
              />
            </Route>
          </Routes>
        </CheckoutProvider>
      </CartProvider>
    </BrowserRouter>
  );
}

export default App;