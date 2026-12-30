import {disconnect,device} from "./pushDisconnect.js";
// Admin and rider credentials stay tab-only. Customers can restore a short-lived
// access token from a server-side, HttpOnly browser session. Local storage only
// holds a non-secret session identifier so tabs can coordinate logout.
const TOKEN = "organigoToken";
const USER = "organigoUser";
const CUSTOMER_STATE = "organigoCustomerSessionState";
const API = "/api/auth/customer-session";
let generation = 0;
let refreshPending = null;
// Observe startup restoration without initiating a second refresh.
export const pendingCustomerRestore = () => refreshPending;
let lastUnauthorizedRecovery = 0;

export const getToken = () => sessionStorage.getItem(TOKEN);
export const getUser = () => {
  try { return JSON.parse(sessionStorage.getItem(USER) || "null"); }
  catch { return null; }
};

function state() {
  try { return localStorage.getItem(CUSTOMER_STATE) || ""; }
  catch { return ""; }
}
function setState(value) {
  try { localStorage.setItem(CUSTOMER_STATE, value); }
  catch { /* Private browsing may disallow persistence. */ }
}
function activeSession(value = state()) {
  return /^[a-f0-9-]{36}$/.test(value);
}
function payload(token) {
  try {
    const part = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(part));
  } catch { return null; }
}
function clearTab() {
  if(getUser()?.role==='customer')disconnect();
  generation++;
  sessionStorage.removeItem("organigoSelectedLocation");
  sessionStorage.removeItem("organigoCartExtras");
  sessionStorage.removeItem(TOKEN);
  sessionStorage.removeItem("organigoAdminLastActivity");
  sessionStorage.removeItem(USER);
}
function changed() {
  window.dispatchEvent(new Event("organigoAuthChanged"));
}

export const saveSession = (token, user) => {
  const previous = getUser();
  const previousToken = getToken();
  const identity = value => JSON.stringify([
    value?.role, value?._id || value?.id || value?.userId || value?.phone
  ]);
  if (identity(previous) !== identity(user)) {
    if(previous?.role==="customer"||device()?.owner==="guest")disconnect();
    sessionStorage.removeItem("organigoSelectedLocation");
    sessionStorage.removeItem("organigoCartExtras");
  }
  try {
    localStorage.removeItem(TOKEN);
    localStorage.removeItem(USER);
  } catch { /* Never store access tokens in local storage. */ }

  generation++;
  sessionStorage.setItem(TOKEN, token);
  sessionStorage.setItem(USER, JSON.stringify(user));

  if (["superadmin", "admin"].includes(user?.role)) {
    sessionStorage.setItem("organigoAdminLastActivity", String(Date.now()));
  } else {
    sessionStorage.removeItem("organigoAdminLastActivity");
  }
  if (previousToken !== token || JSON.stringify(previous) !== JSON.stringify(user)) changed();
};

function sessionRequest(action, body = {}) {
  return fetch(API + "/" + action, {
    method: "POST",
    credentials: "same-origin",
    cache: "no-store",
    headers: { "Content-Type": "application/json", "X-Organigo-Session": "1" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
    ...(action === "logout" ? { keepalive: true } : {})
  });
}

async function revoke(sessionId) {
  try {
    const result = await sessionRequest("logout", { sessionId });
    if (result.ok && state() === "logout:" + sessionId) setState("signed-out");
  } catch { /* Retain the logout marker and retry on the next online event. */ }
}

export const clearSession = () => {
  const user = getUser();
  const sessionId = state();
  clearTab();
  if ((!user || user.role === "customer") && activeSession(sessionId)) {
    setState("logout:" + sessionId);
    void revoke(sessionId);
  }
  changed();
};

// A signed one-use grant is provided only after successful customer login.
// If enrollment is temporarily unavailable, the original tab login still works.
export async function startCustomerSession(data) {
  if (!data.sessionGrant) {
    const previous = state();
    if (activeSession(previous)) {
      setState("logout:" + previous);
      void revoke(previous);
    }
    saveSession(data.token, data.user);
    return false;
  }

  const currentGeneration = ++generation;
  try {
    const response = await sessionRequest("start", { grant: data.sessionGrant });
    const session = await response.json();
    if (generation !== currentGeneration) return false;
    if (response.ok && session.success && session.token &&
        session.user?.role === "customer" && activeSession(session.sessionId)) {
      setState(session.sessionId);
      saveSession(session.token, session.user);
      return true;
    }
  } catch { /* The existing OTP login is still valid in this tab. */ }
  if (generation !== currentGeneration) return false;
  const previous = state();
  if (activeSession(previous)) {
    setState("logout:" + previous);
    void revoke(previous);
  }
  saveSession(data.token, data.user);
  return false;
}

function isCustomerPage() {
  return !/^\/(?:admin(?:-login)?|super-admin|store-admin|franchise|partner|rider(?:-login)?)(?:\/|$)/i.test(window.location.pathname);
}

export function restoreCustomerSession({ force = false } = {}) {
  const sessionId = state();
  if (!activeSession(sessionId)) return Promise.resolve("signed-out");
  const user = getUser();
  if (user && user.role !== "customer") return Promise.resolve("unavailable");
  const decoded = payload(getToken() || "");
  if (!force && decoded?.sid === sessionId && decoded.exp * 1000 > Date.now() + 3600000) {
    return Promise.resolve("restored");
  }
  if (refreshPending) return refreshPending;
  const version = generation;
  const request = (async () => {
    try {
      const response = await sessionRequest("refresh");
      const data = await response.json();
      if (generation !== version || state() !== sessionId) return "unavailable";
      if (response.status === 401 && data.code === "CUSTOMER_SESSION_INVALID") {
        setState("signed-out");
        clearTab();
        changed();
        return "signed-out";
      }
      if (!response.ok || !data.success || !data.token ||
          data.user?.role !== "customer" || data.sessionId !== sessionId) return "unavailable";
      saveSession(data.token, data.user);
      return "restored";
    } catch {
      return "unavailable";
    }
  })().finally(() => {
    if (refreshPending === request) refreshPending = null;
  });
  refreshPending = request;
  return request;
}

// Only a confirmed invalid session clears customer authentication. A network
// error, 429, or temporary server failure must never log out a customer.
export async function recoverCustomerUnauthorized(token) {
  if (getToken() !== token) return "unavailable";
  if (!activeSession()) {
    clearSession();
    return "signed-out";
  }
  if (Date.now() - lastUnauthorizedRecovery < 30000) return "unavailable";
  lastUnauthorizedRecovery = Date.now();
  return restoreCustomerSession({ force: true });
}

export function initializeCustomerSession() {
  const refresh = () => {
    if (!isCustomerPage() || document.visibilityState === "hidden") return;
    const value = state();
    if (value.startsWith("logout:")) void revoke(value.slice(7));
    else void restoreCustomerSession();
  };
  window.addEventListener("focus", refresh);
  window.addEventListener("online", refresh);
  document.addEventListener("visibilitychange", refresh);
  window.setInterval(refresh, 5 * 60 * 1000);

  window.addEventListener("storage", event => {
    if (event.key !== CUSTOMER_STATE && event.key !== null) return;
    if (getUser()?.role && getUser().role !== "customer") return;
    const value = state();
    const current = payload(getToken() || "");
    if (getUser()?.role === "customer" && current?.sid !== value) {
      clearTab();
      changed();
    }
    refresh();
  });

  if (!isCustomerPage()) return Promise.resolve();
  if (state().startsWith("logout:")) {
    void revoke(state().slice(7));
    return Promise.resolve();
  }
  return restoreCustomerSession();
}
