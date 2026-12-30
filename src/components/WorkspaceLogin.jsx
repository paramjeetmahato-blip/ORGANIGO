import { Link, useLocation } from "react-router-dom";
import { useBrand } from "../branding/brand";
import "../styles/common/WorkspaceLogin.css";
import "../styles/common/SuperAdminLogin.css";

const portals = {
  "/rider-login": ["Rider", "Delivery", "Check assigned pickups and update deliveries on your route.", "#984119", "#fff1df",
    "M4 17h2m4 0h5l-2-6H6l-2 6Zm3-9h4m4-3h3l3 12m-5-5 3-2M10 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0Zm13 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z"],
  "/partner/login": ["Partner", "Partner store", "Manage your shop listings, stock and incoming orders.", "#00645d", "#e0f4ef",
    "M4 11v10h16V11M2 8l2-5h16l2 5v1a2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0V8Zm5 13v-6h4v6m3-6h3"],
  "/franchise/login": ["Franchise", "Outlet operations", "Review sales and coordinate daily work at your franchise outlet.", "#604098", "#f1ebfd",
    "M12 3a5 5 0 0 1 5 5c0 4-5 9-5 9S7 12 7 8a5 5 0 0 1 5-5Zm0 4a1 1 0 1 0 0 2 1 1 0 1 0 0-2ZM6 14H4l-2 7h20l-2-7h-2"],
  "/store-admin/login": ["ORGANIGO Operations", "Business & Daily Operations Management", "Check inventory, prepare orders and assign riders for your store.", "#20612e", "#e7f4df",
    "M3 7l9-5 9 5v10l-9 5-9-5V7Zm0 0 9 5 9-5m-9 5v10M8 4l9 5v5"],
  "/super-admin/login": ["Super Admin", "Company Control Centre", "Secure access to company management, business operations and security controls.", "#243653", "#e6edf8",
    "M12 2 3 6v5c0 5 4 9 9 11 5-2 9-6 9-11V6l-9-4Zm-4 9 3 3 5-5"],
  "/admin-login": ["Admin", "Administration", "Access the tools and reports assigned to your account.", "#225990", "#e6f1ff",
    "M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3Zm11 0h7v7h-7Z"]
};

export default function WorkspaceLogin({children}) {
  const brand = useBrand();
  const path = useLocation().pathname.toLowerCase().replace(/\/$/, "");
  const privateOwner =
    path === "/super-admin/login";

  const [role, area, description, ink, tint, symbol] = portals[path] || portals["/admin-login"];
  return <main className={"workspace-entry"+(privateOwner?" owner-secure-entry":"")} style={{"--portal":ink,"--wash":tint}}>
    {privateOwner && (
      <aside className="owner-security-panel">
        <div className="owner-security-brand">
          ORGANIGO / INTERNAL
        </div>

        <div className="owner-security-content">
          <div className="owner-shield">
            <svg viewBox="0 0 24 24" fill="none"
              stroke="currentColor" strokeWidth="1.5"
              aria-hidden="true">
              <path d="M12 2 3 6v5c0 5 4 9 9 11 5-2 9-6 9-11V6Z"/>
              <path d="m8 12 3 3 5-6"/>
            </svg>
          </div>

          <span className="owner-eyebrow">
            COMPANY CONTROL CENTRE
          </span>

          <h2>Your business.<br/>Securely connected.</h2>

          <p>Manage company operations, cities,
          teams and business resources from
          one authorized workspace.</p>

          <ul>
            <li>Multi-factor authentication</li>
            <li>Protected administrative sessions</li>
            <li>Security activity monitoring</li>
            <li>Role-based access control</li>
          </ul>
        </div>

        <small>ORGANIGO · Internal Administration</small>
      </aside>
    )}
    <section aria-labelledby="portal-title">
      <header>
        {privateOwner
          ? <img src={brand.logo} alt={brand.name}/>
          : <Link to="/shop">
              <img src={brand.logo} alt={brand.name}/>
            </Link>}
        <span>{area}</span>
      </header>
      <div className="portal-intro">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d={symbol}/>
        </svg>
        <div><h1 id="portal-title">{role} login</h1><p>{description}</p></div>
      </div>
      {children}
      {privateOwner
        ? <footer>
            Restricted company access.
            Authorized administrators only.
          </footer>
        : <footer>
            Shopping instead?
            <Link to="/login">Customer login</Link>
          </footer>}
    </section>
  </main>;
}
