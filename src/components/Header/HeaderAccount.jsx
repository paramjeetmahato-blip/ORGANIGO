import React from "react";
import { Link, useNavigate } from "react-router-dom";

function HeaderAccount({
  user,
  accountOpen,
  setAccountOpen,
  accountRef,
  onLogout,
}) {
  const navigate = useNavigate();

  return (
    <>
      {/* ACCOUNT DROPDOWN */}

      <div className="header-account" ref={accountRef}>
        <button
          type="button"
          className="header-account-button"
          aria-label="My Account"
          aria-expanded={accountOpen}
          onClick={() => {
            if (!user) {
              navigate("/login");
              return;
            }

            setAccountOpen((prev) => !prev);
          }}
        >
          <span className="account-icon">
            <svg
              viewBox="0 0 24 24"
              width="24"
              height="24"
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
          <div className="account-dropdown">
            <div className="account-dropdown-heading">
              <strong>
                {user.name || "ORGANIGO Customer"}
              </strong>

              <small>{user.phone || ""}</small>
            </div>

            <Link
              to="/my-orders"
              onClick={() => setAccountOpen(false)}
            >
              My Orders
            </Link>

            <Link
              to="/addresses"
              onClick={() => setAccountOpen(false)}
            >
              Address Book
            </Link>

            <Link
              to="/account"
              onClick={() => setAccountOpen(false)}
            >
              Account & Privacy
            </Link>

            <button
              type="button"
              className="account-logout-button"
              onClick={onLogout}
            >
              Logout
            </button>
          </div>
        )}
      </div>

      {/* DESKTOP LOGIN */}

      <Link
        to={user ? "/account" : "/login"}
        className="header-login"
      >
        {user ? "My Account" : "Login"}
      </Link>
    </>
  );
}

export default HeaderAccount;