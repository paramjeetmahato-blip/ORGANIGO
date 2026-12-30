import OwnerSetup from "./OwnerSetup";
import API_BASE_URL from "../../services/api";
import { useState, useRef } from "react";
import { saveSession } from "../../utils/auth";
import { useLocation, useNavigate } from "react-router-dom";
import WorkspaceLogin from "../../components/WorkspaceLogin";

const API_URL = `${API_BASE_URL}/api/auth`;

function AdminLogin() {
  const location = useLocation();
  const path = location.pathname
    .toLowerCase().replace(/\/$/, "");

  const ownerSetup =
    path === "/super-admin/login" &&
    location.hash === "#setup";

  return ownerSetup
    ? <OwnerSetup />
    : <AdminSignIn key={path} />;
}

function AdminSignIn() {
  const navigate = useNavigate();
  const location = useLocation();

  const path = location.pathname.toLowerCase().replace(/\/$/, "");
  const portal =
    path === "/super-admin/login" ? "super-admin" :
    path === "/partner/login" ? "partner" :
    path === "/franchise/login" ? "franchise" :
    "operations";

  const expectedRole =
    portal === "super-admin" ? "superadmin" : "admin";

  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [verificationToken, setVerificationToken] = useState("");

  const [step, setStep] = useState("phone");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const requestLock = useRef(false);

  const cleanPhone = phone.replace(/\D/g, "");

  function beginRequest(){
    if(requestLock.current) return false;
    requestLock.current = true;
    setLoading(true);
    return true;
  }

  function finishRequest(){
    requestLock.current = false;
    setLoading(false);
  }

  function restartVerification(){
    setVerificationToken("");
    setPassword("");
    setShowPassword(false);
    setOtp("");
    setStep("otp");
    setMessage("Verification expired. Enter a fresh Authenticator code.");
  }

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
          cache: "no-store",
          signal: AbortSignal.timeout(15000),
          body: JSON.stringify({ phone: cleanPhone, portal }),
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
      setMessage("Connection unavailable. Please try again.");
    } finally {
      finishRequest();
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
          cache: "no-store",
          signal: AbortSignal.timeout(15000),
          body: JSON.stringify({
            phone: cleanPhone,
            portal,
            otp,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        setMessage(data.message || "OTP verification failed.");
        return;
      }

      if(typeof data.verificationToken !== "string" ||
         !data.verificationToken){
        setMessage("Verification response invalid. Please retry.");
        return;
      }
      setVerificationToken(data.verificationToken);
      setOtp("");
      setStep("password");
      setMessage("Authenticator verified.");

    } catch {
      setMessage("Connection unavailable. Please try again.");
    } finally {
      finishRequest();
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
          cache: "no-store",
          signal: AbortSignal.timeout(15000),
        body: JSON.stringify({
          phone: cleanPhone,
          portal,
          password,
          verificationToken,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        if(response.status === 401 &&
           /expired|verify again|invalid otp verification/i.test(data.message || "")){
          restartVerification();
          return;
        }
        setMessage(data.message || "Admin login failed.");
        return;
      }

      if (typeof data.token !== "string" ||
          !data.token ||
          data.user?.role !== expectedRole) {
        setMessage("Admin account required.");
        return;
      }

      saveSession(data.token, data.user);

      setMessage("Admin Login Successful!");

      {
        const root = {
          "super-admin": "/super-admin",
          operations: path === "/admin-login"
            ? "/admin" : "/store-admin",
          partner: "/partner",
          franchise: "/franchise"
        }[portal];

        const from = location.state?.from;

        const safeReturn =
          typeof from === "string" &&
          (from === root || from.startsWith(root + "/")) &&
          !from.includes("\\") &&
          !from.includes("%") &&
          !from.split("/").some(part =>
            part === "." || part === ".."
          ) &&
          !from.split("/").includes("login");

        navigate(safeReturn ? from : root, {
          replace: true
        });
      }

    } catch {
      setMessage("Connection unavailable. Please try again.");
    } finally {
      finishRequest();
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
            {loading ? "Checking account..." : portal === "super-admin" ? "Continue securely" : "Continue"}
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
            className="login-back-btn" disabled={loading}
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
            className="login-back-btn" disabled={loading}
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
