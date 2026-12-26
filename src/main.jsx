import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/common/index.css'
import BrandProvider from "./branding/BrandProvider";
import App from './App.jsx'
import { initializeCustomerSession } from './utils/auth.js'
import './styles/customer/CustomerTheme.css'

// Root links also work on static hosts without a /login rewrite.
if (window.location.pathname === "/" && /^#(?:invite=[A-Za-z0-9_-]{20}|test=[A-Za-z0-9_-]{32})$/.test(window.location.hash)) {
  window.history.replaceState(null, "", "/login" + window.location.hash)
}

const root = createRoot(document.getElementById("root"));
const renderApp = () => root.render(
  <StrictMode>
    <BrandProvider><App /></BrandProvider>
  </StrictMode>,
);

const restore = initializeCustomerSession();
// Public browsing must not wait for a cold backend. Account/checkout direct
// links wait for restoration so they do not prematurely redirect to login.
const protectedEntry = /^\/(?:account(?:-privacy)?|addresses|my-orders|support|cart|checkout|track-order)(?:\/|$)/i.test(window.location.pathname);
if (protectedEntry) {
  root.render(<div className="organigo-page-loader" role="status">
    <div className="organigo-loading-spinner" />
    <p>Opening your account...</p>
  </div>);
  restore.finally(renderApp);
} else {
  renderApp();
}
