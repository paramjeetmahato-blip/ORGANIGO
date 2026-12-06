import React from "react";
import { Link, useNavigate } from "react-router-dom";
import "../../styles/header/HeaderAccount.css";

function HeaderAccount({
  user,
  accountOpen,
  setAccountOpen,
  accountRef,
}) {
  const navigate = useNavigate();

  const toggleAccount = () => {
    if (!user) {
      navigate("/login");
      return;
    }

    setAccountOpen((prev) => !prev);
  };

  const closeAccount = () => setAccountOpen(false);

  const menuItems = [
    {
      title: "My Orders",
      path: "/my-orders",
      icon: (
        <>
          <path d="M5 8h14l1 12H4L5 8Z" />
          <path d="M9 8a3 3 0 0 1 6 0" />
          <path d="M9 13h6" />
        </>
      ),
    },
    {
      title: "Address Book",
      path: "/addresses",
      icon: (
        <>
          <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" />
          <circle cx="12" cy="10" r="2.5" />
        </>
      ),
    },
    {
      title: "Help & Support",
      path: "/support",
      icon: (
        <>
          <circle cx="12" cy="12" r="9" />
          <path d="M9.5 9a2.5 2.5 0 1 1 4.4 1.6c-1.1 1-1.9 1.4-1.9 3" />
          <path d="M12 17h.01" />
        </>
      ),
    },
    {
      title: "Account & Privacy",
      path: "/account-privacy",
      icon: (
        <>
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21a8 8 0 0 1 16 0" />
          <path d="M19 4v4" />
          <path d="M17 6h4" />
        </>
      ),
    },
    {
      title: "Offers & Coupons",
      path: "/offers",
      icon: (
        <>
          <path d="M20 12V5H4v7a2 2 0 0 1 0 4v3h16v-3a2 2 0 0 1 0-4Z" />
          <path d="M12 5v14" />
          <path d="M9 9h.01M15 15h.01" />
        </>
      ),
    },
    {
      title: "About ORGANIGO",
      path: "/about",
      icon: (
        <>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v5" />
          <path d="M12 8h.01" />
        </>
      ),
    },
  ];

  return (
    <>
      <div className="header-account" ref={accountRef}>
        <button
          type="button"
          className="header-account-button"
          aria-label="My Account"
          aria-expanded={accountOpen}
          onClick={toggleAccount}
        >
          <span className="account-icon">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="12" cy="8" r="4" />
              <path d="M4 21a8 8 0 0 1 16 0" />
            </svg>
          </span>
        </button>

        {user && accountOpen && (
          <div className="organigo-account-overlay">
            <div
              className="organigo-account-backdrop"
              onClick={closeAccount}
            />

            <aside className="organigo-account-drawer">
              <div className="organigo-account-topbar">
                <h2>My Account</h2>

                <button
                  type="button"
                  aria-label="Close account"
                  onClick={closeAccount}
                >
                  ×
                </button>
              </div>

              <nav
                className="organigo-account-menu"
                aria-label="My Account menu"
              >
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
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        {item.icon}
                      </svg>
                    </span>

                    <span>{item.title}</span>
                    <b>›</b>
                  </Link>
                ))}
              </nav>

              <div className="organigo-account-footer">
                ORGANIGO · Freshness • Trust • Convenience
              </div>
            </aside>
          </div>
        )}
      </div>

      <Link
        to={user ? "/account" : "/login"}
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
