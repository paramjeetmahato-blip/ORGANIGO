import {useBrand} from "../../branding/brand";
import { Link, useNavigate, useLocation } from "react-router-dom";
import "../../styles/header/HeaderAccount.css";

const menuItems = [
  {
    title: "My Orders",
    path: "/account/orders", hint: "Track deliveries and view past orders",
    icon: <><path d="M3 7h18l-2 13H5L3 7Z" /><path d="M8 7a4 4 0 0 1 8 0" /><path d="M9 12v3m6-3v3" /></>,
  },
  {
    title: "My Addresses",
    path: "/account/addresses", hint: "Manage delivery locations",
    icon: <><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></>,
  },
  {
    title: "Offers & Coupons",
    path: "/account/offers", hint: "Check available savings",
    icon: <><path d="M20 12v8H4v-8" /><path d="M2 7h20v5H2z" /><path d="M12 7v13" /><path d="M12 7H8a2.5 2.5 0 1 1 2.5-2.5L12 7Zm0 0h4a2.5 2.5 0 1 0-2.5-2.5L12 7Z" /></>,
  },
  {
    title: "Help & Support",
    path: "/account/support", hint: "Quick answers and live chat",
    icon: <><circle cx="12" cy="12" r="9" /><path d="M9.5 9a2.5 2.5 0 1 1 4.2 1.8c-1.1 1-1.7 1.3-1.7 3" /><path d="M12 17.5v.1" /></>,
  },
  {
    title: "Account & Privacy",
    path: "/account/privacy", hint: "Manage your personal data",
    icon: <><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /><path d="m10 15 1.5 1.5L14 14" /></>,
  },
  {
    title: "About ORGANIGO",
    path: "/account/about", hint: "Services and company information",
    icon: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5m0-9h.01" /></>,
  },
];

function HeaderAccount({
  user,
  accountOpen,
  setAccountOpen,
  accountRef,
  onLogout,
}) {
  const brand = useBrand();
  const navigate = useNavigate();
  const shopOrigin = useLocation();

  const closeAccount = () => setAccountOpen(false);

  const toggleAccount = () => {
    if (!user) {
      navigate("/login", {state:{shopOrigin}});
      return;
    }

    if (window.matchMedia("(max-width: 760px)").matches) {
      navigate("/account");
      return;
    }
    setAccountOpen((previous) => !previous);
  };

  const name = user?.name || brand.name+" Customer";
  const phone = user?.phone || user?.mobile || user?.phoneNumber || "";
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");

  return (
    <>
      <div className="header-account" ref={accountRef}>
        <button
          type="button"
          className={`header-account-button ${user ? "is-member" : "is-guest"}`}
          onClick={toggleAccount}
          aria-label={user ? "Open account menu" : "Login to your account"}
          aria-expanded={accountOpen}
        >
          {user ? <span className="account-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="8" r="4" />
              <path d="M5 21a7 7 0 0 1 14 0" />
            </svg>
          </span> :
<span className="v147-guest-login">Login</span>}
          {user && <span className="desktop-account">
    Account <i className="orange-arrow" aria-hidden="true" />
  </span>}
        </button>

        {user && accountOpen && (
          <div className="organigo-account-overlay">
            <div
              className="organigo-account-backdrop"
              onClick={closeAccount}
              aria-hidden="true"
            />

            <aside
              className="organigo-account-drawer"
              aria-label="My account menu"
            >
              <div className="organigo-account-topbar">
                <h2>My Account</h2>

                <button
                  type="button"
                  className="organigo-account-close"
                  onClick={closeAccount}
                  aria-label="Close account menu"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
                    strokeWidth="2" strokeLinecap="round">
                    <path d="m18 6-12 12M6 6l12 12" />
                  </svg>
                </button>
              </div>

              <Link
                to="/account"
                className="organigo-account-profile"
                onClick={closeAccount}
              >
                <span className="organigo-account-avatar">
                  {initials || "O"}
                </span>

                <span className="organigo-account-profile-info">
                  <strong>{name}</strong>
                  <span>{phone ? "Mobile ending in "+String(phone).slice(-4) : "View your profile"}</span>
                  <small>Manage profile &rarr;</small>
                </span>


              </Link>

              <nav className="organigo-account-menu" aria-label="Account links">
                {menuItems.map((item) => (
                  <Link
                    to={item.path}
                    onClick={closeAccount}
                    key={item.path}
                  >
                    <span className="account-menu-icon">
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.7"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        {item.icon}
                      </svg>
                    </span>

                    <span>{item.title.replace("ORGANIGO",()=>brand.name)}<small>{item.hint}</small></span>
                    <b aria-hidden="true">›</b>
                  </Link>
                ))}
              </nav>

              <button
                type="button"
                className="organigo-account-logout"
                onClick={onLogout}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
                  strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M10 17l5-5-5-5" />
                  <path d="M15 12H3" />
                  <path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" />
                </svg>
                <span>Logout</span>
              </button>


            </aside>
          </div>
        )}
      </div>

      <Link
        to={user ? "/account" : "/login"}
        state={user ? undefined : {shopOrigin}}
        className="header-login"
        onClick={(event) => {
          if (user) {
            event.preventDefault();
            toggleAccount();
          }
        }}
      >
        {user ? "My Account" : "Login"}
      </Link>
    </>
  );
}

export default HeaderAccount;
