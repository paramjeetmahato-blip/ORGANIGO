import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  getToken,
  saveSession,
  clearSession,
} from "../utils/auth";

import API_BASE_URL from "../services/api";
import "../styles/customer/Account.css";
import "../styles/customer/AccountResponsive.css";

const API_URL = `${API_BASE_URL}/api/customer`;

const iconPaths = {
  orders: (
    <>
      <rect x="3" y="4" width="18" height="17" rx="2" />
      <path d="M8 4V2m8 2V2M3 10h18M8 15h3m-3 3h7" />
    </>
  ),
  address: (
    <>
      <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" />
      <circle cx="12" cy="10" r="2.5" />
    </>
  ),
  support: (
    <>
      <path d="M4 13v-2a8 8 0 0 1 16 0v2" />
      <rect x="3" y="12" width="4" height="7" rx="2" />
      <rect x="17" y="12" width="4" height="7" rx="2" />
      <path d="M17 19a5 5 0 0 1-5 3h-1" />
    </>
  ),
  offers: (
    <>
      <path d="M20.5 13.5 13 21l-10-10V3h8l9.5 9.5a.7.7 0 0 1 0 1Z" />
      <circle cx="7.5" cy="7.5" r="1" />
      <path d="m11 14 4-4m-3 0h.01M15 14h.01" />
    </>
  ),
  privacy: (
    <>
      <rect x="4" y="10" width="16" height="11" rx="2" />
      <path d="M8 10V7a4 4 0 1 1 8 0v3m-4 4v3" />
    </>
  ),
  about: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5m0-8h.01" />
    </>
  ),
  arrow: <path d="m9 18 6-6-6-6" />,
  phone: (
    <path d="M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm4 15h2" />
  ),
  edit: (
    <>
      <path d="m15 5 4 4M4 20l4-.8L19 8a2.8 2.8 0 0 0-4-4L4 15l-.8 5Z" />
    </>
  ),
  logout: (
    <>
      <path d="M10 17l5-5-5-5m5 5H3" />
      <path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" />
    </>
  ),
  check: <path d="m5 12 4 4L19 6" />,
};

function AccountIcon({ name, className = "" }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {iconPaths[name]}
    </svg>
  );
}

function Account() {
  const navigate = useNavigate();
  const goToLogin = useCallback(() => {
  navigate("/login", {
    state: { from: "/account" },
    replace: true,
  });
}, [navigate]);

  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  const [form, setForm] = useState({
    name: "",
    email: "",
  });

  // LOAD CUSTOMER PROFILE
  const loadProfile = useCallback(async () => {
    try {
      const token = getToken();

      if (!token) {
        goToLogin();
        return;
      }

      const response = await fetch(`${API_URL}/profile`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to load profile.");
      }

      setUser(data.user);

      setForm({
        name: data.user.name || "",
        email: data.user.email || "",
      });

      saveSession(token, data.user);
    } catch (error) {
      setMessage(error.message);

      if (
        error.message.toLowerCase().includes("expired") ||
        error.message.toLowerCase().includes("invalid")
      ) {
        clearSession();
        goToLogin();
      }
    } finally {
      setLoading(false);
    }
  }, [goToLogin]);

  useEffect(() => {
    const timer = setTimeout(loadProfile, 0);
    return () => clearTimeout(timer);
  }, [loadProfile]);

  // UPDATE PROFILE
  const handleSave = async (e) => {
    e.preventDefault();

    setSaving(true);
    setMessage("");

    try {
      const token = getToken();

      if (!token) {
        clearSession();
        goToLogin();
        return;
      }

      const response = await fetch(`${API_URL}/profile`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: form.name.trim(),
          email: form.email.trim(),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Profile update failed.");
      }

      setUser(data.user);

      setForm({
        name: data.user.name || "",
        email: data.user.email || "",
      });

      saveSession(token, data.user);

      setEditing(false);
      setMessage("Profile updated successfully!");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setSaving(false);
    }
  };

  // LOGOUT
  const handleLogout = () => {
    clearSession();
    navigate("/");
  };

  if (loading) {
    return (
      <div className="account-loading">
        <div className="account-loader" />
        <span>Loading your account...</span>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="account-loading">
        <div className="account-error-box">
          <p>{message || "Unable to load your account."}</p>
          <button type="button" onClick={goToLogin}>
            Login Again
          </button>
        </div>
      </div>
    );
  }

  const customerName = user.name?.trim() || "Customer";
  const initials = customerName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");

  const menuItems = [
    {
      icon: "orders",
      title: "My Orders",
      description: "Track, manage and view your orders",
      link: "/account/orders",
    },
    {
      icon: "address",
      title: "Address Book",
      description: "Manage your delivery addresses",
      link: "/account/addresses",
    },
    {
      icon: "support",
      title: "Help & Support",
      description: "We are here to help you",
      link: "/account/support",
    },
    {
      icon: "offers",
      title: "Offers & Coupons",
      description: "Discover deals and special offers",
      link: "/account/offers",
    },
    {
      icon: "privacy",
      title: "Account & Privacy",
      description: "Manage your account privacy",
      link: "/account/privacy",
    },
    {
      icon: "about",
      title: "About ORGANIGO",
      description: "Know more about ORGANIGO",
      link: "/account/about",
    },
  ];

  return (
    <main className="account-page">
      <div className="account-container">

        <div className="account-breadcrumb">
          <Link to="/">Home</Link>
          <span>/</span>
          <span>My Account</span>
        </div>

        <div className="account-heading">
          <div>
            <span className="account-eyebrow">YOUR ORGANIGO</span>
            <h1>My Account</h1>
            <p>Manage your profile, orders and preferences.</p>
          </div>
        </div>

        {/* CUSTOMER PROFILE */}
        <section className="account-profile-card">

          <div className="account-profile-main">
            <div className="account-avatar">
              {initials || "C"}
            </div>

            <div className="account-profile-info">
              <span className="account-welcome-label">
                WELCOME BACK
              </span>

              <h2>{customerName}</h2>

              <div className="account-phone">
                <AccountIcon name="phone" />
                <span>{user.phone || "Mobile number not available"}</span>
                {user.phone && (
                  <span className="account-verified">
                    <AccountIcon name="check" />
                    Registered
                  </span>
                )}
              </div>

              {user.email && (
                <p className="account-email">{user.email}</p>
              )}
            </div>
          </div>

          <div className="account-member-badge">
            <span className="account-member-dot" />
            ORGANIGO CUSTOMER
          </div>

        </section>

        {/* PERSONAL INFORMATION */}
        <nav className="customer-shortcuts" aria-label="Account shortcuts">
          {menuItems.slice(0,3).map(item => (
            <Link key={item.link} to={item.link}>
              <AccountIcon name={item.icon} />
              <span><strong>{item.title}</strong><small>{item.description}</small></span>
            </Link>
          ))}
        </nav>
        <section className="account-edit-section">

          <div className="account-edit-heading">
            <div>
              <span className="account-section-kicker">
                PROFILE SETTINGS
              </span>
              <h2>Personal Information</h2>
              <p>Keep your account details up to date.</p>
            </div>

            {!editing && (
              <button
                type="button"
                className="account-edit-button"
                onClick={() => {
                  setForm({
                    name: user.name || "",
                    email: user.email || "",
                  });
                  setEditing(true);
                  setMessage("");
                }}
              >
                <AccountIcon name="edit" />
                Edit Profile
              </button>
            )}
          </div>

          {message && (
            <div className="account-message" role="status">
              {message}
            </div>
          )}

          {editing && (
            <form className="account-profile-form" onSubmit={handleSave}>

              <label htmlFor="account-name">Full Name</label>
              <input
                id="account-name"
                type="text"
                value={form.name}
                onChange={(e) =>
                  setForm({ ...form, name: e.target.value })
                }
                required
                maxLength={60}
                placeholder="Enter your full name"
              />

              <label htmlFor="account-phone">Mobile Number</label>
              <input
                id="account-phone"
                type="text"
                value={user.phone || ""}
                disabled
                readOnly
              />

              <label htmlFor="account-email">Email Address</label>
              <input
                id="account-email"
                type="email"
                value={form.email}
                onChange={(e) =>
                  setForm({ ...form, email: e.target.value })
                }
                placeholder="Enter your email address"
              />

              <div className="account-form-buttons">
                <button
                  type="submit"
                  disabled={saving}
                  className="account-save-button"
                >
                  {saving ? "Saving..." : "Save Changes"}
                </button>

                <button
                  type="button"
                  className="account-cancel-button"
                  onClick={() => {
                    setEditing(false);
                    setMessage("");
                  }}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

        </section>




        <section className="account-options-section">
          <div className="account-section-heading">
            <h2>More for you</h2>
          </div>

          <div className="account-menu-grid">
            {menuItems.slice(3).map(item => (
              <Link
                key={item.link}
                to={item.link}
                className="account-menu-card"
              >
                <span className={`account-menu-icon account-icon-${item.icon}`}>
                  <AccountIcon name={item.icon} />
                </span>

                <span className="account-menu-content">
                  <h3>{item.title}</h3>
                  <p>{item.description}</p>
                </span>

                <span className="account-menu-arrow">
                  <AccountIcon name="arrow" />
                </span>
              </Link>
            ))}
          </div>
        </section>

        {/* LOGOUT */}

        <section className="account-logout-section">
          <button
            type="button"
            className="account-logout-button"
            onClick={handleLogout}
          >
            <AccountIcon name="logout" />
            <span>Logout</span>
          </button>

          <p className="account-logout-note">
            You can securely sign in again whenever you want.
          </p>
        </section>

      </div>
    </main>
  );
}

export default Account;
