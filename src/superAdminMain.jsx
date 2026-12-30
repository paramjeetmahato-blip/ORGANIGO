import { StrictMode, Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate
} from "react-router-dom";

import BrandProvider from "./branding/BrandProvider";
import { getToken, getUser } from "./utils/auth";
import "./styles/common/index.css";
import "./styles/common/PageLoader.css";

const Admin = lazy(() => import("./admin/pages/Admin"));
const AdminLogin = lazy(() => import("./admin/pages/AdminLogin"));

function OwnerRoute() {
  if (!getToken() || getUser()?.role !== "superadmin") {
    return <Navigate to="/super-admin/login" replace/>;
  }
  return <Admin/>;
}

function PrivateNotFound() {
  return <main style={{
    maxWidth:480,
    margin:"15vh auto",
    padding:24,
    textAlign:"center"
  }}>
    <h1>Page unavailable</h1>
    <p>This application is reserved for company administration.</p>
    <a href="/super-admin">Company Control Centre</a>
  </main>;
}

function Loading() {
  return <div className="organigo-page-loader" role="status">
    <div className="organigo-loading-spinner"/>
    <p>Opening secure workspace...</p>
  </div>;
}

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <BrandProvider>
      <BrowserRouter>
        <Suspense fallback={<Loading/>}>
          <Routes>
            <Route path="/" element={
              <Navigate to="/super-admin" replace/>
            }/>
            <Route path="/super-admin.html" element={
              <Navigate to="/super-admin" replace/>
            }/>
            <Route path="/super-admin/login" element={<AdminLogin/>}/>
            <Route path="/super-admin/*" element={<OwnerRoute/>}/>
            <Route path="*" element={<PrivateNotFound/>}/>
          </Routes>
        </Suspense>
      </BrowserRouter>
    </BrandProvider>
  </StrictMode>
);
