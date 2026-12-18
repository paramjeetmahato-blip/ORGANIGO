import {useBrand} from "../branding/brand";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { NavLink, Outlet, useNavigate, useLocation, Link } from "react-router-dom";
import { getToken, getUser, clearSession } from "../utils/auth";
import API_BASE_URL from "../services/api";
import "../styles/customer/AccountLayout.css";

const API_URL = `${API_BASE_URL}/api/customer`;

const menuItems = [
  { label: "My Orders", path: "/account/orders", icon: "orders" },
  { label: "My Addresses", path: "/account/addresses", icon: "address" },
  { label: "Offers & Coupons", path: "/account/offers", icon: "offers" },
  { label: "Help & Support", path: "/account/support", icon: "support" },
  { label: "Account & Privacy", path: "/account/privacy", icon: "privacy" },
  { label: "About ORGANIGO", path: "/account/about", icon: "about" },
];

const icons = {
  orders: <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 8h8M8 12h8M8 16h5" /></>,
  address: <><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></>,
  offers: <><path d="M20 13 13 20 3 10V3h7l10 10Z" /><circle cx="7.5" cy="7.5" r="1" /></>,
  support: <><path d="M4 13v-2a8 8 0 0 1 16 0v2" /><rect x="3" y="12" width="4" height="7" rx="2" /><rect x="17" y="12" width="4" height="7" rx="2" /></>,
  privacy: <><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 1 1 8 0v3" /></>,
  about: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5m0-8h.01" /></>,
};

function SidebarIcon({ name }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"
      aria-hidden="true">
      {icons[name]}
    </svg>
  );
}

function AccountLayout() {
  const brand = useBrand();
  const navigate = useNavigate();
  const { pathname, key } = useLocation();
  const content = useRef(null);
  useLayoutEffect(() => {
    const pane = content.current;
    const entry = "accountScroll:" + key;
    const top = Number(sessionStorage.getItem(entry)) || 0;
    pane.scrollTop = top;
    let observer;
    if (top > pane.scrollTop) {
      observer = new MutationObserver(() => {
        pane.scrollTop = top;
        if (pane.scrollTop >= top) observer.disconnect();
      });
      observer.observe(pane, { childList: true, subtree: true });
    }
    const stop = () => observer?.disconnect();
    pane.addEventListener("wheel", stop);
    pane.addEventListener("touchstart", stop);
    return () => {
      stop();
      pane.removeEventListener("wheel", stop);
      pane.removeEventListener("touchstart", stop);
      if (pane.scrollTop > 0) sessionStorage.setItem(entry, String(pane.scrollTop));
      else sessionStorage.removeItem(entry);
    };
  }, [key]);
  const overview = pathname.replace(/\/$/, "") === "/account";
  const [user, setUser] = useState(() => getUser());


  useEffect(() => {
    const token = getToken();

    if (!token) {
      navigate("/login", {
        state: { from: pathname },
        replace: true,
      });
      return;
    }

    if (overview) return;
    const controller = new AbortController();
    const loadUser = async () => {
      try {
        const response = await fetch(`${API_URL}/profile`, {
          signal:controller.signal,
          headers: { Authorization: `Bearer ${token}` },
        });

        const data = await response.json();

        if (controller.signal.aborted || getToken()!==token) return;
        if (response.status === 401) {
          clearSession();
          navigate("/login", { state: { from: pathname }, replace: true });
          return;
        }
        if (!response.ok) {
          throw new Error(data.message || "Unable to load account.");
        }

        setUser(data.user);
      } catch {
        // Keep the cached profile on transient failures.
      }
    };

    loadUser();

    const syncUser = () => setUser(getUser());
    window.addEventListener("organigoAuthChanged", syncUser);

    return () => {
      controller.abort();
      window.removeEventListener("organigoAuthChanged", syncUser);
    };
  }, [navigate,pathname,overview]);

  const customerName = user?.name?.trim() || brand.name+" Customer";
  const phone = user?.phone || user?.mobile || user?.phoneNumber || "";
  const initials = customerName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");

  const handleLogout = () => {
    clearSession();
    navigate("/", { replace: true });
  };

  return (
    <section className={overview ? "organigo-account-page account-overview" : "organigo-account-page"}>
      <div className="organigo-account-layout">


        {!overview && <aside className="organigo-account-sidebar">
          <div className="organigo-account-customer">
            <div className="organigo-account-avatar">{initials || "O"}</div>

            <div className="organigo-account-customer-info">
              <strong>{customerName}</strong>
              <span>{phone || "Customer account"}</span>
            </div>
          </div>

          <Link
            to="/account"
            className="organigo-account-manage"
          >
            Manage your account <span>›</span>
          </Link>

          <div className="organigo-account-menu-heading">MY ACCOUNT</div>

          <nav className="organigo-account-nav">
            {menuItems.map((item) => (
              <NavLink
                key={item.path}
                to={item.path}
                className={({ isActive }) =>
                  `organigo-account-nav-link ${isActive ? "active" : ""}`
                }
              >
                <SidebarIcon name={item.icon} />
                <span>{item.label.replace("ORGANIGO",()=>brand.name)}</span>
                <span className="organigo-account-nav-arrow">›</span>
              </NavLink>
            ))}
          </nav>

          <div className="organigo-account-sidebar-bottom">
            <button type="button" className="organigo-account-logout" onClick={handleLogout}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
                strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                <path d="M10 17l5-5-5-5m5 5H3" />
                <path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" />
              </svg>
              Logout
            </button>
            <p>Freshness • Trust • Convenience</p>
          </div>
        </aside>}

        <main ref={content} key={pathname} className="organigo-account-content">
          <Outlet />
        </main>
      </div>
    </section>
  );
}

export default AccountLayout;
