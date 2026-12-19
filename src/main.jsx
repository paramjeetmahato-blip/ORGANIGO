import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/common/index.css'
import BrandProvider from "./branding/BrandProvider";
import App from './App.jsx'
import './styles/customer/CustomerTheme.css'

// Root links also work on static hosts without a /login rewrite.
if (window.location.pathname === "/" && /^#(?:invite=[A-Za-z0-9_-]{20}|test=[A-Za-z0-9_-]{32})$/.test(window.location.hash)) {
  window.history.replaceState(null, "", "/login" + window.location.hash)
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrandProvider><App /></BrandProvider>
  </StrictMode>,
)
