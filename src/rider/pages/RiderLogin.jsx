import { riderPhone } from "../../utils/riderPhone.mjs";
import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import API_BASE_URL from "../../services/api";
import { saveSession } from "../../utils/auth";
import WorkspaceLogin from "../../components/WorkspaceLogin";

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
    <WorkspaceLogin>
      <form onSubmit={handleLogin}>
          {error && (
            <div className="portal-notice" role="alert">
              {error}
            </div>
          )}

          <label htmlFor="rider-phone">
            Mobile number
          </label>

          <div className="login-input-wrapper">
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

          <div className="login-input-wrapper">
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
            className="login-submit-btn"
            disabled={loading}
          >
            {loading ? "Signing in..." : "Sign in as rider"}
          </button>

          <div className="portal-note">
            Unable to access your account?
            <br />
            Contact your store administrator.
          </div>

      </form>
    </WorkspaceLogin>
  );
}

export default RiderLogin;
