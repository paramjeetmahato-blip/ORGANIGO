import { riderPhone } from "../../utils/riderPhone.mjs";
import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import API_BASE_URL from "../../services/api";
import { saveSession } from "../../utils/auth";
import "../../styles/rider/RiderLogin.css";

function RiderLogin() {
  const navigate = useNavigate();
  const location=useLocation();

  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleLogin = async (event) => {
    event.preventDefault();
    if (loading) return;

    setError("");

    if (!/^[6-9]\d{9}$/.test(phone)) {
      setError("Enter a valid 10-digit mobile number.");
      return;
    }

    if (!password) {
      setError("Please enter your password.");
      return;
    }

    try {
      setLoading(true);

      const response = await fetch(
        `${API_BASE_URL}/api/auth/rider-login`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ phone, password }),
        }
      );

      const data = await response.json();

      if (
        !response.ok ||
        !data.success ||
        !data.token ||
        data.user?.role !== "rider"
      ) {
        throw new Error(data.message || "Unable to login.");
      }

      saveSession(data.token, data.user);

      navigate(/^\/rider(?:\/|$)/.test(location.state?.from) ? location.state.from : "/rider", { replace: true });
    } catch (err) {
      setError(err.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="rider-login-page">

      <section className="rider-login-brand">
        <img src="/organigo-final.png" alt="ORGANIGO" />

        <span className="rider-login-badge">
          DELIVERY PARTNER PORTAL
        </span>

        <h1>Deliver happiness.<br />Every day.</h1>

        <p>
          Manage your deliveries, track your orders
          and stay connected with ORGANIGO.
        </p>

        <div className="rider-login-brand-footer">
          ORGANIGO Delivery Network
        </div>
      </section>

      <section className="rider-login-panel">
        <form
          className="rider-login-form"
          onSubmit={handleLogin}
        >
          <span className="rider-login-label">
            PARTNER ACCESS
          </span>

          <h2>Welcome back</h2>

          <p className="rider-login-description">
            Sign in to your delivery partner account.
          </p>

          {error && (
            <div className="rider-login-error" role="alert">
              {error}
            </div>
          )}

          <label htmlFor="rider-phone">
            Mobile number
          </label>

          <div className="rider-login-phone">
            <span>+91</span>

            <input
              id="rider-phone"
              type="tel"
              inputMode="numeric"
              autoComplete="username"
              placeholder="Enter mobile number"
              maxLength={24}
              value={phone}
              onChange={(e) =>
                setPhone(
                  riderPhone(e.target.value)
                )
              }
              required
            />
          </div>

          <label htmlFor="rider-password">
            Password
          </label>

          <div className="rider-login-password">
            <input
              id="rider-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />

            <button
              type="button"
              aria-label={showPassword ? "Hide password" : "Show password"}
              onClick={() => setShowPassword(!showPassword)}
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>

          <button
            type="submit"
            className="rider-login-submit"
            disabled={loading}
          >
            {loading ? "Signing in..." : "Sign in"}
          </button>

          <div className="rider-login-support">
            Unable to access your account?
            <br />
            Contact your store administrator.
          </div>

          <div className="rider-login-copyright">
            © {new Date().getFullYear()} ORGANIGO
          </div>
        </form>
      </section>
    </main>
  );
}

export default RiderLogin;
