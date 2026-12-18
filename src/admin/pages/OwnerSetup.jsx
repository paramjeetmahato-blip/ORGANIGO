import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import API from "../../services/api";
import { saveSession } from "../../utils/auth";

const hex = bytes => Array.from(bytes, n => n.toString(16).padStart(2,"0")).join("");
function loadSetup() {
  const saved = sessionStorage.getItem("ownerSetup");
  if (saved) return JSON.parse(saved);
  const proof = hex(crypto.getRandomValues(new Uint8Array(32)));
  const secret = Array.from(crypto.getRandomValues(new Uint8Array(32)),
    n => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"[n & 31]).join("");
  const data = { proof, secret };
  sessionStorage.setItem("ownerSetup", JSON.stringify(data));
  return data;
}

export default function OwnerSetup() {
  const navigate = useNavigate();
  const [setup] = useState(loadSetup);
  const [digest,setDigest] = useState("");
  const [show,setShow] = useState(false);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");
  useEffect(() => {
    crypto.subtle.digest("SHA-256", new TextEncoder().encode(setup.proof))
      .then(buffer => setDigest(hex(new Uint8Array(buffer))));
  },[setup]);

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    const form = new FormData(e.currentTarget);
    const {name,phone,password,confirm,otp} = Object.fromEntries(form);
    if (password !== confirm) return setMessage("Passwords do not match.");
    setBusy(true);
    try {
      const response = await fetch(API + "/api/auth/setup-testing-owner", {
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({...setup,name,phone,password,otp})
      });
      const result = await response.json();
      if (!response.ok) return setMessage(result.message || "Check the setup details.");
      sessionStorage.removeItem("ownerSetup");
      saveSession(result.token,result.user);
      navigate("/admin",{replace:true});
    } catch { setMessage("Connection failed. Please try again."); }
    finally { setBusy(false); }
  }

  return <main style={{background:"#f3f8f4",minHeight:"100dvh",padding:"24px 12px",color:"#173d2a"}}>
    <form onSubmit={submit} className="owner-setup">
      <style>{`
        .owner-setup{margin:auto;max-width:460px;background:white;border:1px solid #d6e5dc;padding:24px;border-radius:20px;display:grid;gap:12px;box-shadow:0 10px 32px #1344250d}
        .owner-setup label{display:grid;gap:5px;font-size:14px;font-weight:600}
        .owner-setup input,.owner-setup button{font:inherit;border-radius:10px;border:1px solid #bbd3c6;padding:12px;width:100%;box-sizing:border-box;min-width:0}
        .owner-setup button{background:#e8f7ed;color:#086b32;cursor:pointer;font-weight:700}
        .owner-setup small,.owner-setup code{overflow-wrap:anywhere;line-height:1.5}
        .owner-setup p,.owner-setup h2{margin:0}
      `}</style>
      <strong style={{color:"#087238"}}>ORGANIGO / TESTING</strong>
      <h2>Set up Super Admin</h2>
      <label>Name<input required name="name" autoComplete="name" /></label>
      <label>Mobile number<input required name="phone" type="tel" pattern="[6-9][0-9]{9}" autoComplete="tel-national" /></label>
      <label>New password<input required name="password" type="password" minLength={12} placeholder="At least 12 characters" autoComplete="new-password" /></label>
      <label>Confirm password<input required name="confirm" type="password" minLength={12} autoComplete="new-password" /></label>
      <button type="button" onClick={()=>setShow(!show)}>{show?"Hide setup key":"Show Authenticator setup key"}</button>
      {show && <><small>Google Authenticator &gt; + &gt; Enter a setup key. Name it ORGANIGO and choose Time based. Keep this key private.</small>
        <code style={{userSelect:"all",fontSize:16}}>{setup.secret}</code></>}
      <label>Google Authenticator code<input name="otp" required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code" /></label>
      {message && <p role="alert" style={{color:"#962d18"}}>{message}</p>}
      <button disabled={busy} style={{background:"#086b32",color:"white"}}>{busy?"Saving...":"Create Super Admin"}</button>
      <small>Keep this tab open until setup is complete.</small>
      <small>Tab ID: {digest}</small>
    </form>
  </main>;
}
