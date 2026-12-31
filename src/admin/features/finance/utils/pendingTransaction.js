// Only the opaque company ID (storage key) and UUID (value) are persisted.
// No amount, UTR, proof, contact, form data or token belongs here.
export const PENDING_UNAVAILABLE = "unavailable";
const eventName = "organigo-finance-pending-changed";
const validCompany = value => typeof value === "string" && /^[a-f0-9]{24}$/.test(value);
const validRequest = value => typeof value === "string" &&
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value);
const storageKey = companyId => "organigo.finance.pending.v1." + companyId;

export function readPending(companyId, env = globalThis) {
  if (!companyId) return "";
  if (!validCompany(companyId)) return PENDING_UNAVAILABLE;
  try {
    const value = env.localStorage.getItem(storageKey(companyId));
    return value === null ? "" : validRequest(value) ? value : PENDING_UNAVAILABLE;
  } catch {
    return PENDING_UNAVAILABLE;
  }
}

export function subscribePending(listener) {
  window.addEventListener("storage", listener);
  window.addEventListener(eventName, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(eventName, listener);
  };
}

// Web Locks prevents two tabs in the same browser origin from overwriting
// each other's pending key. If storage or locking is unavailable, fail closed.
async function changePending(companyId, key, remove, env) {
  if (!validCompany(companyId) || !validRequest(key)) throw Error("Invalid recovery identity.");
  const locks = env.navigator?.locks;
  if (!locks?.request) {
    throw Error("Transaction recovery requires a secure browser with Web Locks support.");
  }
  return locks.request(storageKey(companyId), { mode: "exclusive" }, async () => {
    const current = readPending(companyId, env);
    if (current === PENDING_UNAVAILABLE) {
      throw Error("Recovery storage is unavailable or invalid. Do not clear it; check the journal.");
    }
    if (remove) {
      if (current !== key) return false; // Never remove another request.
      env.localStorage.removeItem(storageKey(companyId));
    } else {
      if (current && current !== key) {
        throw Error("Resolve the pending transaction in this browser before posting a new one.");
      }
      env.localStorage.setItem(storageKey(companyId), key);
    }
    if (readPending(companyId, env) !== (remove ? "" : key)) {
      throw Error("Unable to verify recovery storage.");
    }
    env.dispatchEvent?.(new Event(eventName));
    return true;
  });
}
export const claimPending = (companyId, key, env = globalThis) =>
  changePending(companyId, key, false, env);
export const releasePending = (companyId, key, env = globalThis) =>
  changePending(companyId, key, true, env);
