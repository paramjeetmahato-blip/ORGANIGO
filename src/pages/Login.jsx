import {useBrand} from "../branding/brand";
import API_BASE_URL from "../services/api";
import { useEffect, useState } from "react";
import { saveSession, clearSession } from "../utils/auth";
import { Link, useNavigate, useLocation } from "react-router-dom";
import "../styles/customer/CustomerAuth.css";

import TesterAccess from "./TesterAccess";
import Home from "./Home";
import Header from "../components/Header";

const API_URL = `${API_BASE_URL}/api/auth`;

function browserKey() {
  const key = "organigoSandboxBrowser";
  let device = localStorage.getItem(key);
  if (!device || !/^[a-f0-9]{64}$/.test(device)) {
    device = Array.from(crypto.getRandomValues(new Uint8Array(32)),
      byte => byte.toString(16).padStart(2, "0")).join("");
    localStorage.setItem(key, device);
  }
  return device;
}

function testerDetails(share) {
  if (share) return { share, device: browserKey() };
  try {
    const device = localStorage.getItem("organigoSandboxBrowser");
    return device && /^[a-f0-9]{64}$/.test(device) ? { device } : {};
  } catch {
    return {};
  }
}

function Login() {
  const brand = useBrand();
  const navigate = useNavigate();
  const location = useLocation();

  // =====================================
  // STATES
  // =====================================

  const share = /^#test=([A-Za-z0-9_-]{32})$/.exec(location.hash)?.[1];
  const invite = /^#invite=([A-Za-z0-9_-]{20})$/.exec(location.hash)?.[1];
  const [owner, setOwner] = useState(false);

  const [phone, setPhone] = useState(share && location.search === "?demo" ? "0000000002" : "");
  const [otp, setOtp] = useState("");
  const [name, setName] = useState("");

  const [step, setStep] = useState("login");
  const [verificationToken, setVerificationToken] = useState("");

  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const [devOtp, setDevOtp] = useState("");
  const [resendTimer, setResendTimer] = useState(0);


  const [demo, setDemo] = useState(false);
  const [demoAvailable, setDemoAvailable] = useState(false);
  useEffect(() => {
    if (share || invite) return;
    const controller = new AbortController();
    fetch(API_URL + "/tester-mode", { signal: controller.signal })
      .then(response => response.ok && response.json())
      .then(data => setDemoAvailable(data?.enabled === true))
      .catch(() => {});
    return () => controller.abort();
  }, [share, invite]);

  const cleanPhone = phone.replace(/\D/g, "");
  const phoneAllowed = /^[6-9]\d{9}$/.test(cleanPhone) ||
    (share ? ["0000000001", "0000000002"].includes(cleanPhone) : cleanPhone === "0000000000");

  // =====================================
  // OTP RESEND TIMER
  // =====================================

  useEffect(() => {
    if (resendTimer <= 0) return;

    const timer = setTimeout(() => {
      setResendTimer((previous) => previous - 1);
    }, 1000);

    return () => clearTimeout(timer);
  }, [resendTimer]);

  // =====================================
  // FINISH CUSTOMER LOGIN
  // =====================================

  const finishLogin = (data) => {
    if (!data.token || data.user?.role !== "customer") {
      setMessage("Customer authentication failed.");
      return;
    }

    clearSession();
    saveSession(data.token, data.user);

    window.dispatchEvent(new Event("organigoAuthChanged"));

    setMessage("Login successful!");

    const redirectPath = location.state?.from || "/";

    setTimeout(() => {
      navigate(redirectPath, { replace: true });
    }, 700);
  };

  // =====================================
  // STEP 1: REQUEST OTP
  // =====================================

  const handleContinue = async (e, useDemo = false) => {
    setDemo(useDemo);
    e.preventDefault();

    setMessage("");
    setDevOtp("");

    if (!useDemo && !phoneAllowed) {
      setMessage("Please enter a valid 10-digit mobile number.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(
        API_URL + (useDemo ? "/demo-customer/request" : share ? "/shared-test/request" : "/request-customer-login-otp"),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(useDemo ? { device: browserKey() } : {
            phone: cleanPhone,
            ...testerDetails(share),
            ...(cleanPhone === "0000000000" ? {
              testKey: window.prompt("Private test access key") || "",
            } : {}),
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        setMessage(data.message || "Unable to send OTP.");
        return;
      }

      setStep("otp");
      setOtp("");
      setResendTimer(60);

      setMessage(data.message || "OTP sent successfully.");

      if (data.devOtp) {
        setDevOtp(data.devOtp);
      }
    } catch (error) {
      console.error("Customer OTP Request Error:", error);
      setMessage("Server connection failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // =====================================
  // STEP 2: VERIFY OTP
  // =====================================

  const handleVerifyOTP = async (e) => {
    e.preventDefault();

    setMessage("");

    if (!/^\d{6}$/.test(otp)) {
      setMessage("Please enter a valid 6-digit OTP.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(
        API_URL + (demo ? "/demo-customer/verify" : share ? "/shared-test/verify" : "/verify-customer-login-otp"),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(demo ? { device: browserKey(), otp } : {
            phone: cleanPhone,
            ...testerDetails(share),
            otp,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        setMessage(data.message || "OTP verification failed.");
        return;
      }

      // EXISTING CUSTOMER
      if (!data.isNewCustomer) {
        finishLogin(data);
        return;
      }

      // NEW CUSTOMER
      if (data.isNewCustomer && data.verificationToken) {
        setVerificationToken(data.verificationToken);
        setStep("profile");
        setMessage("Mobile number verified successfully!");
        return;
      }

      setMessage("Unable to verify customer account.");
    } catch (error) {
      console.error("OTP Verification Error:", error);
      setMessage("Server connection failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // =====================================
  // STEP 3: COMPLETE CUSTOMER PROFILE
  // =====================================

  const handleCompleteProfile = async (e) => {
    e.preventDefault();

    setMessage("");

    const cleanName = name.trim().replace(/\s+/g, " ");

    if (cleanName.length < 3 || cleanName.length > 50) {
      setMessage("Please enter a name between 3 and 50 characters.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(
        `${API_URL}/complete-customer-profile`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            name: cleanName,
            verificationToken,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        setMessage(data.message || "Unable to create account.");
        return;
      }

      finishLogin(data);
    } catch (error) {
      console.error("Customer Profile Error:", error);
      setMessage("Server connection failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // =====================================
  // RESEND OTP
  // =====================================

  const resendOTP = async () => {
    if (resendTimer > 0 || loading) return;

    setMessage("");
    setDevOtp("");
    setLoading(true);

    try {
      const response = await fetch(
        API_URL + (demo ? "/demo-customer/request" : share ? "/shared-test/request" : "/request-customer-login-otp"),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(demo ? { device: browserKey() } : {
            phone: cleanPhone,
            ...testerDetails(share),
            ...(cleanPhone === "0000000000" ? {
              testKey: window.prompt("Private test access key") || "",
            } : {}),
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        setMessage(data.message || "Unable to resend OTP.");
        return;
      }

      setOtp("");
      setResendTimer(60);

      setMessage(data.devOtp ? "Use the new test OTP below." : "A new OTP has been sent.");

      if (data.devOtp) {
        setDevOtp(data.devOtp);
      }
    } catch (error) {
      console.error("Resend OTP Error:", error);
      setMessage("Server connection failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // =====================================
  // BACK TO PHONE
  // =====================================

  const backToPhone = () => {
    setStep("login");
    setOtp("");
    setDevOtp("");
    setVerificationToken("");
    setResendTimer(0);
    setMessage("");
  };

  // =====================================
  // BACK TO LOGIN
  // =====================================

  const backToLogin = () => {
    setStep("login");
    setPhone("");
    setOtp("");
    setName("");
    setDevOtp("");
    setVerificationToken("");
    setResendTimer(0);
    setMessage("");
  };

  // =====================================
  // MAIN UI
  // =====================================

  return (
    <div className="auth-page">

      {/* DESKTOP BACKGROUND */}

      <div className="auth-desktop-background">
        <Header />
        <Home />
      </div>

      {/* DARK BACKDROP */}

      <div className="auth-backdrop"></div>

      {/* LOGIN CONTAINER */}

      <div className="auth-container">

        {/* LOGIN CARD */}

        <div className="auth-card">

          {/* BACK BUTTON */}

          <button
            type="button"
            className="auth-back-button"
            aria-label="Go back"
            onClick={() => {
              if (step === "login") {
                navigate("/");
              } else if (step === "profile") {
                backToPhone();
              } else {
                backToLogin();
              }
            }}
          >
            ←
          </button>

          <div className="login-intro">
            <div className="auth-brand">
              <img src={brand.logo} alt={brand.name} />
            </div>
              <h2>{brand.tagline}</h2>
              <p className="auth-service-line">Freshly Picked. Perfectly Prepped. Made for Every Day.</p>
              <div className="auth-service-grid" aria-label={brand.name+" services"}>
                <span className="auth-service-badge"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 8h14l1 13H4L5 8Zm4 0V6a3 3 0 0 1 6 0v2" /></svg>Grocery</span>
                <span className="auth-service-badge"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 18 18 4l2 2-8 8-4 1-4 3Zm0 3h16" /></svg>Fresh Cut</span>
                <span className="auth-service-badge"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 12h11a5.5 5.5 0 0 1-11 0ZM15 8h6l-1 13h-4L15 8Zm3 0 2-5" /></svg>Salads &amp; Juices</span>
                <span className="auth-service-badge"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 5V3h8v2M4 7h16v6H4zM4 15h16v6H4z" /></svg>School Tiffin</span>
              </div>
          </div>

          <div className="login-panel">
            {/* =====================================
                STEP 1: PHONE NUMBER
            ===================================== */}

            {(invite || owner) && (
              <TesterAccess api={API_URL} invite={invite} onSuccess={finishLogin}
                onClose={() => setOwner(false)} />
            )}
            {!invite && !owner && step === "login" && (
              <>
                <h2 className="login-title">Log in or Sign up</h2>
                {share && <p className="auth-subtitle">Test login - your OTP will appear here</p>}

                <form onSubmit={handleContinue}>
                  <label className="phone-input-wrapper" htmlFor="login-phone">
                    <span>+91</span>

                    <input
                      id="login-phone"
                      aria-label="Mobile number"
                      name="phone"
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      placeholder="Enter mobile number"
                      value={phone}
                      onChange={(e) => {
                        setPhone(
                          e.target.value.replace(/\D/g, "").slice(0, 10)
                        );
                        setMessage("");
                      }}
                      maxLength={10}
                      required
                    />
                  </label>

                  <button
                    type="submit"
                    className="auth-primary-button"
                    disabled={loading || !phoneAllowed}
                  >
                    {loading ? "Sending OTP..." : <>Continue <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" /></svg></>}
                  </button>
                </form>

                {demoAvailable ? (
                  <button type="button" className="auth-demo-action" disabled={loading}
                    onClick={event => handleContinue(event, true)}>
                    Try Developer OTP · Demo customer
                  </button>
                ) : <p className="auth-trust-line"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="3" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></svg>OTP-based login</p>}

              </>
            )}

            {/* =====================================
                STEP 2: OTP VERIFICATION
            ===================================== */}

            {step === "otp" && (
              <>
                <h2>Verify Mobile Number</h2>

                <p className="auth-subtitle">
                  {devOtp ? "Enter the test OTP shown below for" : "Enter the 6-digit OTP sent to"}
                </p>

                <div className="auth-phone-display">
                  <span>{demo ? "Demo customer" : "+91 " + cleanPhone}</span>

                  <button type="button" onClick={backToPhone}>
                    Change
                  </button>
                </div>

                <form onSubmit={handleVerifyOTP}>
                  <label htmlFor="login-otp">6-Digit OTP</label>

                  <input
                    id="login-otp"
                    name="otp"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    placeholder="Enter OTP"
                    value={otp}
                    onChange={(e) => {
                      setOtp(
                        e.target.value.replace(/\D/g, "").slice(0, 6)
                      );
                      setMessage("");
                    }}
                    maxLength={6}
                    required
                  />

                  {devOtp && (
                    <p className="dev-otp" role="status">
                      Developer OTP: <strong>{devOtp}</strong>
                    </p>
                  )}

                  <button
                    type="submit"
                    className="auth-primary-button"
                    disabled={loading}
                  >
                    {loading ? "Verifying..." : "Verify & Continue"}
                  </button>
                </form>

                <div className="auth-resend-section">
                  {resendTimer > 0 ? (
                    <p>
                      Resend OTP in <strong>{resendTimer}s</strong>
                    </p>
                  ) : (
                    <button
                      type="button"
                      className="auth-link-button"
                      onClick={resendOTP}
                      disabled={loading}
                    >
                      Resend OTP
                    </button>
                  )}
                </div>
              </>
            )}

            {/* =====================================
                STEP 3: NEW CUSTOMER PROFILE
            ===================================== */}

            {step === "profile" && (
              <>
                <h2>Welcome to {brand.name}!</h2>

                <p className="auth-subtitle">
                  Let's create your account.
                </p>

                <div className="auth-phone-display">
                  <span>{demo ? "Demo customer" : "+91 " + cleanPhone}</span>
                  <span>✓ Verified</span>
                </div>

                <form onSubmit={handleCompleteProfile}>
                  <label htmlFor="customer-name">Your Name</label>

                  <input
                    id="customer-name"
                    name="name"
                    type="text"
                    autoComplete="name"
                    placeholder="Enter your full name"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      setMessage("");
                    }}
                    maxLength={50}
                    required
                  />

                  <button
                    type="submit"
                    className="auth-primary-button"
                    disabled={loading}
                  >
                    {loading ? "Creating Account..." : "Create Account"}
                  </button>
                </form>

                <p className="auth-subtitle">
                  Your mobile number is your login ID.
                </p>
              </>
            )}

            {/* MESSAGE */}

            {message && (
              <p
                className="auth-message"
                role="status"
                aria-live="polite"
              >
                {message}
              </p>
            )}

            {/* TERMS */}

            <div className="auth-terms">
              By continuing, you agree to our{" "}

              <Link to="/about/terms" target="_blank" rel="noopener noreferrer">
                Terms of Service
              </Link>

              {" & "}

              <Link to="/about/privacy" target="_blank" rel="noopener noreferrer">
                Privacy Policy
              </Link>.
            </div>
            <p className="auth-local-line">Made for Chaibasa, Jharkhand.</p>
          </div>

        </div>
      </div>
    </div>
  );
}

export default Login;