import {useBrand} from "../branding/brand";
import API_BASE_URL from "../services/api";
import { useEffect, useState, useRef, useLayoutEffect } from "react";
import { startCustomerSession } from "../utils/auth";
import { Link, useNavigate, useLocation } from "react-router-dom";
import "../styles/customer/CustomerAuth.css";

import TesterAccess from "./TesterAccess";
import DepartmentPhoto from "../components/DepartmentPhoto";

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

function Login({overlay = false}) {
  const dialog = useRef(null);
  useLayoutEffect(() => {
    const element = dialog.current;
    element.showModal();
    element.focus({preventScroll:true});
    return () => element.close();
  }, []);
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

  const finishLogin = async (data) => {
    if (!data.token || data.user?.role !== "customer") {
      setMessage("Customer authentication failed.");
      return;
    }

    const persistent = await startCustomerSession(data);
    setMessage(persistent ? "Login successful!" :
      "Login successful for this tab. Browser session could not be saved.");

    const redirectPath = location.state?.from || "/";

    setTimeout(() => {
      if (location.state?.shopOrigin) navigate(-1);
      else navigate(redirectPath, { replace: true });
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

    if (!/^\d{4}$/.test(otp)) {
      setMessage("Please enter a valid 4-digit OTP.");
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
        await finishLogin(data);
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

      await finishLogin(data);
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
    <dialog ref={dialog} aria-label="Customer login"
      className={overlay ? "customer-login-dialog over-shop" : "customer-login-dialog"}
      onCancel={event => {
        event.preventDefault();
        dialog.current.querySelector(".auth-back-button")?.click();
      }}>
    <div className="auth-page customer-signin">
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
                if (location.state?.shopOrigin) navigate(-1);
                else navigate("/shop", {replace:true});
              } else if (step === "profile") {
                backToPhone();
              } else {
                backToLogin();
              }
            }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7"/></svg>
          </button>

          {step === "login" && !owner && !invite && (
            <div className="signin-cover" aria-hidden="true">
              <DepartmentPhoto collection="cards" name="Kitchen" width={320}/>
              <DepartmentPhoto collection="login" name="Fresh" width={560} priority/>
              <img src="/services/grocery.jpg" alt="" />
              <img src="/services/fresh-cut.jpg" alt="" />
              <img src="/services/school-tiffin.jpg" alt="" />
              <img src="/categories/meals.jpg" alt="" />
              <img src="/services/salads-juices.jpg" alt="" />
            </div>
          )}
          <div className="login-panel">
            <div className="auth-brand"><img src={brand.logo} alt={brand.name}/></div>

            {/* =====================================
                STEP 1: PHONE NUMBER
            ===================================== */}

            {(invite || owner) && (
              <TesterAccess api={API_URL} invite={invite} onSuccess={finishLogin}
                onClose={() => setOwner(false)} />
            )}
            {!invite && !owner && step === "login" && (
              <>
                <h1 className="login-title">{brand.tagline}</h1>
                <p className="signin-action">Log in or sign up</p>
                {!share && <p className="signin-guide">We&rsquo;ll send a 4-digit code to your mobile.</p>}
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
                    {import.meta.env.DEV && import.meta.env.MODE === "customer-otp"
                      ? "Developer OTP · Demo customer" : "Try developer OTP"}
                  </button>
                ) : <p className="auth-trust-line"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="3" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></svg>Secure login with a one-time code</p>}

              </>
            )}

            {/* =====================================
                STEP 2: OTP VERIFICATION
            ===================================== */}

            {step === "otp" && (
              <>
                <h2>Verify Mobile Number</h2>

                <p className="auth-subtitle">
                  {devOtp ? "Enter the test OTP shown below for" : "Enter the 4-digit OTP sent to"}
                </p>

                <div className="auth-phone-display">
                  <span>{demo ? "Demo customer" : "+91 " + cleanPhone}</span>

                  <button type="button" onClick={backToPhone}>
                    Change
                  </button>
                </div>

                <form onSubmit={handleVerifyOTP}>
                  <label htmlFor="login-otp">4-Digit OTP</label>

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
                        e.target.value.replace(/\D/g, "").slice(0, 4)
                      );
                      setMessage("");
                    }}
                    maxLength={4}
                    required
                  />

                  {devOtp && (
                    <p className="dev-otp" role="status">
                      Developer OTP: <strong>{devOtp}</strong>
                      {import.meta.env.DEV && demo && (
                        <button type="button" className="auth-demo-action" disabled={loading}
                          onClick={() => {setOtp(String(devOtp));setMessage("");}}>
                          Fill OTP
                        </button>
                      )}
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
                <h2>Your {brand.name} account!</h2>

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
            <p className="auth-local-line">Need help? <a href="/about/help">Contact support</a></p>
          </div>

        </div>
      </div>
    </div>
    </dialog>
  );
}

export default Login;
