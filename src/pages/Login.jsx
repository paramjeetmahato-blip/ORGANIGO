import TestingMediaImage from "../components/TestingMediaImage";
import {useBrand} from "../branding/brand";
import API_BASE_URL from "../services/api";
import { useEffect, useState, useRef, useLayoutEffect } from "react";
import {readLocation,writeLocation} from "../utils/customerLocation";
import {digits,customerResponse,destination,readReply} from "../utils/customerOtp.mjs";
import { getToken,getUser,startCustomerSession } from "../utils/auth";
import { Link, useNavigate, useLocation } from "react-router-dom";
import "../styles/customer/CustomerAuth.css";

import TesterAccess from "./TesterAccess";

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
  const field=useRef(null);
  const request=useRef(null);
  const mounted=useRef(false);
  const [caret,setCaret]=useState(0);
  useLayoutEffect(() => {
    const element = dialog.current;
    mounted.current=true;
    element.showModal();
    element.focus({preventScroll:true});
    return () => {mounted.current=false;request.current?.abort();element.close()};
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

  useLayoutEffect(()=>{
    if(step!=="otp")return;
    const input=field.current;
    input.focus();
    const reveal=()=>input.scrollIntoView({block:"nearest"});
    window.visualViewport?.addEventListener("resize",reveal);
    return ()=>window.visualViewport?.removeEventListener("resize",reveal);
  },[step]);

  const closeLogin=(success=false)=>{
    if(location.state?.shopOrigin && window.history.state?.idx>0)navigate(-1);
    else navigate(destination(success?location.state?.from||location.state?.shopOrigin:location.state?.shopOrigin),{replace:true});
  };

  const finishLogin = async (data) => {
    if(!customerResponse(data)){
      setMessage("Invalid customer session. Please request a new code.");
      return;
    }
    const guest=!getUser()?readLocation():null;
    try{
      await startCustomerSession(data);
      if(!mounted.current)return;
      const current=getUser();
      if(!getToken()||current?.role!=="customer"||
          (current.id||current._id)!==(data.user.id||data.user._id)){
        setMessage("Your session changed. Please sign in again.");
        return;
      }
    }catch{
      setMessage("Unable to save your session. Allow browser storage and try again.");
      return;
    }
    // Carry only a guest-selected delivery point, never a saved customer address.
    if(["manual","gps"].includes(guest?.source)&&!readLocation()&&
        Number.isFinite(guest.latitude)&&Math.abs(guest.latitude)<=90&&
        Number.isFinite(guest.longitude)&&Math.abs(guest.longitude)<=180){
      try{
        writeLocation(guest);
        window.dispatchEvent(new Event("organigoLocationUpdated"));
      }catch{/* The existing picker remains available. */}
    }
    closeLogin(true);
  };

  // STEP 1: REQUEST OTP
  // =====================================

  const handleContinue = async (e, useDemo = false) => {
    e.preventDefault();
    if(request.current)return;
    setDemo(useDemo);

    setMessage("");
    setDevOtp("");

    if (!useDemo && !phoneAllowed) {
      setMessage("Please enter a valid 10-digit mobile number.");
      return;
    }

    request.current=new AbortController();
    setLoading(true);

    try {
      const response = await fetch(
        API_URL + (useDemo ? "/demo-customer/request" : share ? "/shared-test/request" : "/request-customer-login-otp"),
        {
          method: "POST",
          signal:AbortSignal.any([request.current.signal,AbortSignal.timeout(20000)]),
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

      const data = await readReply(response);
      if(!mounted.current)return;

      if (!response.ok || data.success!==true) {
        setMessage(data.message || "Unable to send OTP.");
        return;
      }

      setStep("otp");
      setOtp("");
      setResendTimer(60);

      setMessage("");

      if (/^\d{4}$/.test(String(data.devOtp))) {
        setDevOtp(String(data.devOtp));
      }
    } catch (error) {
      if(mounted.current)setMessage(error?.name==="TimeoutError"?"Connection timed out. Please retry.":"Connection failed. Check your network and try again.");
    } finally {
      request.current=null;
      if(mounted.current)setLoading(false);
    }
  };

  // =====================================
  // STEP 2: VERIFY OTP
  // =====================================

  const handleVerifyOTP = async (e) => {
    e.preventDefault();
    if(request.current)return;

    setMessage("");

    if (!/^\d{4}$/.test(otp)) {
      setMessage("Please enter a valid 4-digit OTP.");
      return;
    }

    request.current=new AbortController();
    setLoading(true);

    try {
      const response = await fetch(
        API_URL + (demo ? "/demo-customer/verify" : share ? "/shared-test/verify" : "/verify-customer-login-otp"),
        {
          method: "POST",
          signal:AbortSignal.any([request.current.signal,AbortSignal.timeout(20000)]),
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

      const data = await readReply(response);
      if(!mounted.current)return;

      if (!response.ok || data.success!==true) {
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
      if(mounted.current)setMessage(error?.name==="TimeoutError"?"Connection timed out. Please retry.":"Connection failed. Check your network and try again.");
    } finally {
      request.current=null;
      if(mounted.current)setLoading(false);
    }
  };

  // =====================================
  // STEP 3: COMPLETE CUSTOMER PROFILE
  // =====================================

  const handleCompleteProfile = async (e) => {
    e.preventDefault();
    if(request.current)return;

    setMessage("");

    const cleanName = name.trim().replace(/\s+/g, " ");

    if (cleanName.length < 3 || cleanName.length > 50) {
      setMessage("Please enter a name between 3 and 50 characters.");
      return;
    }

    request.current=new AbortController();
    setLoading(true);

    try {
      const response = await fetch(
        `${API_URL}/complete-customer-profile`,
        {
          method: "POST",
          signal:AbortSignal.any([request.current.signal,AbortSignal.timeout(20000)]),
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            name: cleanName,
            verificationToken,
          }),
        }
      );

      const data = await readReply(response);
      if(!mounted.current)return;

      if (!response.ok || data.success!==true) {
        setMessage(data.message || "Unable to create account.");
        return;
      }

      await finishLogin(data);
    } catch (error) {
      if(mounted.current)setMessage(error?.name==="TimeoutError"?"Connection timed out. Please retry.":"Connection failed. Check your network and try again.");
    } finally {
      request.current=null;
      if(mounted.current)setLoading(false);
    }
  };

  // =====================================
  // RESEND OTP
  // =====================================

  const resendOTP = async () => {
    if (request.current || resendTimer > 0 || loading) return;

    setMessage("");
    setDevOtp("");
    request.current=new AbortController();
    setLoading(true);

    try {
      const response = await fetch(
        API_URL + (demo ? "/demo-customer/request" : share ? "/shared-test/request" : "/request-customer-login-otp"),
        {
          method: "POST",
          signal:AbortSignal.any([request.current.signal,AbortSignal.timeout(20000)]),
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

      const data = await readReply(response);
      if(!mounted.current)return;

      if (!response.ok || data.success!==true) {
        setMessage(data.message || "Unable to resend OTP.");
        return;
      }

      setOtp("");
      setResendTimer(60);

      setMessage("New code sent.");
      field.current?.focus();

      if (/^\d{4}$/.test(String(data.devOtp))) {
        setDevOtp(String(data.devOtp));
      }
    } catch (error) {
      if(mounted.current)setMessage(error?.name==="TimeoutError"?"Connection timed out. Please retry.":"Connection failed. Check your network and try again.");
    } finally {
      request.current=null;
      if(mounted.current)setLoading(false);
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
    <dialog data-step={step} ref={dialog} aria-label="Customer login"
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
            disabled={loading}
            aria-label={step === "login" ? "Close login" : "Go back"}
            onClick={() => {
              if (step === "login") {
                closeLogin();
              } else if (step === "profile") {
                backToPhone();
              } else {
                backToLogin();
              }
            }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d={step === "login" ? "M6 6l12 12M18 6L6 18" : "M20 12H4m7-7-7 7 7 7"}/></svg>
          </button>

          {step === "login" && !owner && !invite && (
            <div className="signin-cover" aria-hidden="true">
              <TestingMediaImage src="/services/table.jpg" alt="" fetchPriority="high" />
              <strong>Fresh picks.<br/><em>Happy plates.</em></strong>
            </div>
          )}
          <div className="login-panel" key={step}>
            <div className="auth-brand"><TestingMediaImage src={brand.logo} alt={brand.name}/></div>

            {/* =====================================
                STEP 1: PHONE NUMBER
            ===================================== */}

            {(invite || owner) && (
              <TesterAccess api={API_URL} invite={invite} onSuccess={finishLogin}
                onClose={() => setOwner(false)} />
            )}
            {!invite && !owner && step === "login" && (
              <>
                <h1 className="login-title">Log in or sign up</h1>
                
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
                          e.target.value.replace(/\D/g, "").replace(/^(?:91|0)(?=[6-9]\d{9}$)/, "").slice(0, 10)
                        );
                        setMessage("");
                      }}
                      maxLength={20}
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
                <button type="button" className="otp-close" aria-label="Close login" disabled={loading} onClick={()=>closeLogin()}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m5 5 14 14M19 5 5 19"/></svg>
                </button>
                <h2 className="otp-title"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true"><path d="m12 2 8 3v6q0 7-8 11-8-4-8-11V5z"/><path d="m8 11 3 3 5-6"/></svg>Verify Your Number</h2>
                <div className="otp-recipient"><span>{demo?"Demo customer":"+91 "+cleanPhone}</span>
                  <button type="button" disabled={loading} onClick={backToPhone}>Change number</button>
                </div>
                <form onSubmit={handleVerifyOTP} aria-busy={loading}>
                  <label htmlFor="login-otp">Enter the 4-digit code</label>
                  <div className="otp-cells">
                    {[0,1,2,3].map(i=><span key={i} aria-hidden="true" data-current={i===Math.min(3,caret)}>{otp[i]}</span>)}
                    <input ref={field} id="login-otp" name="otp" type="text" inputMode="numeric"
                      autoComplete="one-time-code" required pattern="[0-9]{4}" readOnly={loading}
                      value={otp} onSelect={e=>setCaret(e.currentTarget.selectionStart)}
                      onClick={e=>{const el=e.currentTarget;const pos=Math.min(otp.length,Math.floor((e.clientX-el.getBoundingClientRect().left)*4/el.clientWidth));if(pos>=0)el.setSelectionRange(pos,pos===otp.length?pos:pos+1)}}
                      onPaste={e=>{const value=digits(e.clipboardData.getData("text"));if(!loading&&value.length===4){e.preventDefault();setOtp(value);setCaret(4);setMessage("");requestAnimationFrame(()=>field.current?.setSelectionRange(4,4))}}}
                      onChange={e=>{const value=digits(e.target.value);setOtp(value);setCaret(Math.min(value.length,e.target.selectionStart));setMessage("")}}/>
                  </div>
                  {devOtp&&<div className="otp-test">
                    <span>Developer testing mode <strong>{devOtp}</strong></span>
                    <button type="button" disabled={loading} onClick={()=>{setOtp(devOtp);setCaret(4);setMessage("");field.current?.focus();requestAnimationFrame(()=>field.current?.setSelectionRange(4,4))}}>Use OTP</button>
                  </div>}
                  <button type="submit" className="auth-primary-button" disabled={loading||otp.length!==4}>
                    {loading?<><span className="otp-spinner" aria-hidden="true"/>Please wait…</>:"Verify & Continue"}
                  </button>
                </form>
                <div className="otp-resend">{resendTimer>0?<span>Resend code in {resendTimer}s</span>:
                  <button type="button" disabled={loading} onClick={resendOTP}>Resend OTP</button>}</div>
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
