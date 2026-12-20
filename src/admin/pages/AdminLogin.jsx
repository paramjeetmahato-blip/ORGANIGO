import OwnerSetup from "./OwnerSetup";
import API_BASE_URL from "../../services/api";
import { useState } from "react";
import { saveSession } from "../../utils/auth";
import { useLocation, useNavigate } from "react-router-dom";
import WorkspaceLogin from "../../components/WorkspaceLogin";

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
    <WorkspaceLogin>
      <ol className="portal-steps" aria-label="Sign-in progress">
        {["phone","otp","password"].map((key,index) =>
          <li key={key} aria-current={step === key ? "step" : undefined}>
            {index + 1}. {["Mobile","Verify","Password"][index]}
          </li>
        )}
      </ol>
      {step === "otp" && <p>Enter the current 6-digit code from Google Authenticator.</p>}
      {/* PHONE STEP */}
      {step === "phone" && (

        <form onSubmit={requestOTP} className="login-form">

          <label htmlFor="portal-phone">Mobile Number</label>

          <div className="login-input-wrapper">

            <span className="country-code">+91</span>

            <input
              type="tel" inputMode="numeric" maxLength={10}
              placeholder="Enter mobile number"
              id="portal-phone" autoComplete="username"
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
          </button>

        </form>

      )}

      {/* OTP STEP */}
      {step === "otp" && (

        <form onSubmit={verifyOTP} className="login-form">

          <label htmlFor="portal-otp">Authenticator code</label>

          <div className="login-input-wrapper otp-input-wrapper">
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              placeholder="Enter 6-digit code"
              id="portal-otp" autoComplete="one-time-code"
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

          <label htmlFor="portal-password">Password</label>

          <div className="login-input-wrapper">

            <input
              type={showPassword ? "text" : "password"}
              placeholder="Enter your password"
              id="portal-password" autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />

            <button
              type="button"
              className="portal-reveal" aria-label={showPassword ? "Hide password" : "Show password"}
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

      {message && <p className="portal-notice" role="status">{message}</p>}
    </WorkspaceLogin>
  );
}

export default AdminLogin;
