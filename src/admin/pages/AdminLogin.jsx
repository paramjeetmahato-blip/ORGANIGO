import OwnerSetup from "./OwnerSetup";
import API_BASE_URL from "../../services/api";
import { useState } from "react";
import { saveSession } from "../../utils/auth";
import { useLocation, useNavigate, Link } from "react-router-dom";
import "../../styles/common/Auth.css";

const API_URL = `${API_BASE_URL}/api/auth`;

function AdminLogin() {
  return window.location.hash === "#setup" ? <OwnerSetup /> : <AdminSignIn />;
}

function AdminSignIn() {
  const navigate = useNavigate();
  const location=useLocation();

  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [verificationToken, setVerificationToken] = useState("");

  const [step, setStep] = useState("phone");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const cleanPhone = phone.replace(/\D/g, "");

  // STEP 1: REQUEST OTP
  const requestOTP = async (e) => {
    e.preventDefault();
    setMessage("");

    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      setMessage("Enter valid 10-digit mobile number.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(
        `${API_URL}/request-admin-login-otp`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phone: cleanPhone }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        setMessage(data.message || "OTP request failed.");
        return;
      }

      if (data.authenticator !== true) {
        setMessage("Google Authenticator setup required. Contact your administrator.");
        return;
      }
      setOtp("");
      setStep("otp");

    } catch {
      setMessage("Server connection failed.");
    } finally {
      setLoading(false);
    }
  };

  // STEP 2: VERIFY OTP
  const verifyOTP = async (e) => {
    e.preventDefault();
    setMessage("");

    if (!/^\d{6}$/.test(otp)) {
      setMessage("Enter a 6-digit Authenticator code.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(
        `${API_URL}/verify-admin-login-otp`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            phone: cleanPhone,
            otp,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        setMessage(data.message || "OTP verification failed.");
        return;
      }

      setVerificationToken(data.verificationToken);
      setOtp("");
      setStep("password");
      setMessage("Authenticator verified.");

    } catch {
      setMessage("Server connection failed.");
    } finally {
      setLoading(false);
    }
  };

  // STEP 3: ADMIN LOGIN
  const handleLogin = async (e) => {
    e.preventDefault();
    setMessage("");

    if (!password) {
      setMessage("Please enter your password.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(`${API_URL}/admin-login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: cleanPhone,
          password,
          verificationToken,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setMessage(data.message || "Admin login failed.");
        return;
      }

      if (!["admin", "superadmin"].includes(data.user?.role)) {
        setMessage("Admin account required.");
        return;
      }

      saveSession(data.token, data.user);

      setMessage("Admin Login Successful!");

      setTimeout(() => {
        navigate(/^\/(admin|store-admin|super-admin|franchise|partner)(?:\/|$)/.test(location.state?.from) ? location.state.from : location.pathname.replace(/\/login$/, "") === "/admin-login" ? "/admin" : location.pathname.replace(/\/login$/, ""), { replace: true });
      }, 700);

    } catch {
      setMessage("Server connection failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="organigo-login-page">

      {/* BACKGROUND DECORATION */}
      <div className="login-decoration login-decoration-one"></div>
      <div className="login-decoration login-decoration-two"></div>

      <div className="login-main-card">

        {/* LEFT BRANDING PANEL */}
        <div className="login-brand-panel">

          <Link to="/" className="login-brand-logo">
            <img src="/organigo-final.png" alt="ORGANIGO" style={{ width: "min(100%, 260px)", height: "auto", background: "#fff", borderRadius: 8 }} />
          </Link>

          <div className="brand-content">

            <span className="brand-small-label">
              MANAGEMENT PORTAL
            </span>

            <h1>
              Manage your
              <br />
              business with
              <br />
              <span>confidence.</span>
            </h1>

            <p>
              Welcome to your ORGANIGO control center.
              Manage products, orders, customers and
              delivery operations from one place.
            </p>

            <div className="brand-features">

              <div className="brand-feature">
                <span>✓</span>
                Secure Admin Access
              </div>

              <div className="brand-feature">
                <span>✓</span>
                Smart Business Management
              </div>

              <div className="brand-feature">
                <span>✓</span>
                Real-time Operations
              </div>

            </div>

          </div>

          <div className="brand-footer">
            <span>GROW SMART. DELIVER FRESH.</span>
            <span>© 2026 ORGANIGO</span>
          </div>

        </div>

        {/* RIGHT LOGIN PANEL */}
        <div className="login-form-panel">

          <div className="login-mobile-logo">
            <img src="/organigo-final.png" alt="ORGANIGO" style={{ width: "min(100%, 220px)", height: "auto" }} />
          </div>

          <div className="login-form-content">

            <div className="login-security-badge">
              <span className="security-dot"></span>
              SECURE ADMIN PORTAL
            </div>

            <h2>
              {step === "phone" && ({"/franchise/login":"Franchise login","/partner/login":"Partner login","/store-admin/login":"Store Admin login","/super-admin/login":"Super Admin login"}[location.pathname] || "Welcome back!")}
              {step === "otp" && "Google Authenticator"}
              {step === "password" && "Almost there!"}
            </h2>

            <p className="login-description">
              {step === "phone" &&
                "Use your registered mobile number, Google Authenticator and password."}

              {step === "otp" &&
                "Open Google Authenticator and enter the current 6-digit code for this admin account."}

              {step === "password" &&
                "Authenticator verified. Enter your password."}
            </p>

            {/* STEP INDICATOR */}
            <div className="login-progress">

              <div className={`progress-step ${step === "phone" || step === "otp" || step === "password" ? "active" : ""}`}>
                <span>1</span>
                <small>Mobile</small>
              </div>

              <div className={`progress-line ${step !== "phone" ? "completed" : ""}`}></div>

              <div className={`progress-step ${step === "otp" || step === "password" ? "active" : ""}`}>
                <span>2</span>
                <small>Verify</small>
              </div>

              <div className={`progress-line ${step === "password" ? "completed" : ""}`}></div>

              <div className={`progress-step ${step === "password" ? "active" : ""}`}>
                <span>3</span>
                <small>Login</small>
              </div>

            </div>

            {/* PHONE STEP */}
            {step === "phone" && (

              <form onSubmit={requestOTP} className="login-form">

                <label>Mobile Number</label>

                <div className="login-input-wrapper">

                  <span className="country-code">🇮🇳 +91</span>

                  <input
                    type="tel"
                    placeholder="Enter mobile number"
                    value={phone}
                    onChange={(e) =>
                      setPhone(
                        e.target.value.replace(/\D/g, "").slice(0, 10)
                      )
                    }
                    required
                  />

                </div>

                <button
                  type="submit"
                  className="login-submit-btn"
                  disabled={loading}
                >
                  {loading ? "Checking account..." : "Continue"}
                  {!loading && <span>→</span>}
                </button>

              </form>

            )}

            {/* OTP STEP */}
            {step === "otp" && (

              <form onSubmit={verifyOTP} className="login-form">

                <label>Authenticator code</label>

                <div className="login-input-wrapper otp-input-wrapper">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="Enter 6-digit code"
                    value={otp}
                    onChange={(e) =>
                      setOtp(
                        e.target.value.replace(/\D/g, "").slice(0, 6)
                      )
                    }
                    required
                  />
                </div>

                <p className="otp-phone-text">
                  Verification for +91 {cleanPhone}
                </p>

                <button
                  type="submit"
                  className="login-submit-btn"
                  disabled={loading}
                >
                  {loading ? "Verifying..." : "Verify code"}
                  {!loading && <span>→</span>}
                </button>

                <button
                  type="button"
                  className="login-back-btn"
                  onClick={() => {
                    setStep("phone");
                    setOtp("");
                    setMessage("");
                  }}
                >
                  ← Change mobile number
                </button>

              </form>

            )}

            {/* PASSWORD STEP */}
            {step === "password" && (

              <form onSubmit={handleLogin} className="login-form">

                <label>Admin Password</label>

                <div className="login-input-wrapper">

                  <input
                    type={showPassword ? "text" : "password"}
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />

                  <button
                    type="button"
                    className="password-toggle"
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>

                </div>

                <button
                  type="submit"
                  className="login-submit-btn"
                  disabled={loading}
                >
                  {loading ? "Logging in..." : "Login to Dashboard"}
                  {!loading && <span>→</span>}
                </button>

                <button
                  type="button"
                  className="login-back-btn"
                  onClick={() => {
                    setStep("phone");
                    setPassword("");
                    setOtp("");
                    setVerificationToken("");
                    setMessage("");
                  }}
                >
                  ← Start again
                </button>

              </form>

            )}

            {message && (
              <div className={`auth-message ${message.toLowerCase().includes("failed") || message.toLowerCase().includes("valid") || message.toLowerCase().includes("required") ? "error" : "success"}`}>
                {message}
              </div>
            )}

          </div>

          <div className="login-bottom">

            <div className="login-protected">
              <span>🔒</span>
              Protected Admin Access
            </div>

            <Link to="/" className="login-back-website">
              ← Back to Website
            </Link>

          </div>

        </div>

      </div>

    </div>
  );
}

export default AdminLogin;