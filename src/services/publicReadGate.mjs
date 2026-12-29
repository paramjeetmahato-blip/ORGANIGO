// Shared cooldown for the storefront read budget. A 429/Retry-After is never
// retried early by a different component, event, or manual retry in this tab.
export function retryDelay(value, now, fallback) {
  const seconds = typeof value === "string" && /^\d+$/.test(value.trim())
    ? Number(value) * 1000 : NaN;
  const date = !Number.isFinite(seconds) && value ? Date.parse(value) - now : NaN;
  return Math.max(1000, Number.isFinite(seconds) ? seconds : Number.isFinite(date) ? date : fallback);
}

export function makePublicReadGate(now = Date.now) {
  let blockedUntil = 0;
  let status = 429;
  function check() {
    if (now() >= blockedUntil) return;
    const error = new Error(status === 429
      ? "Store is receiving too many requests. Please try again shortly."
      : "Store is temporarily busy. Please try again shortly.");
    error.status = status;
    error.retryAt = blockedUntil;
    throw error;
  }
  function observe(response) {
    const retryAfter = response.headers.get("Retry-After");
    if (response.status !== 429 && !(response.status === 503 && retryAfter)) return;
    const time = now();
    const delay = retryDelay(retryAfter, time, response.status === 429 ? 60000 : 5000);
    if (time + delay >= blockedUntil) {
      blockedUntil = time + delay;
      status = response.status;
    }
  }
  return { check, observe };
}

// Read failures are classified without exposing raw browser or backend messages.
export function publicReadError(kind, status) {
  const error = new Error("Catalogue read failed.");
  error.kind = kind;
  if (status !== undefined) error.status = status;
  return error;
}

export function classifyReadFailure(error) {
  if (error?.kind) return error.kind;
  if (error?.name === "AbortError") return "cancelled";
  if (error?.name === "TimeoutError") return "timeout";
  if (error instanceof TypeError) return "network";
  return "unknown";
}

export function shouldRetryRead(error, attempt) {
  return attempt === 0 && !error?.retryAt &&
    (["network", "timeout"].includes(classifyReadFailure(error)) ||
      [502, 503, 504].includes(error?.status));
}

export function storefrontError(error) {
  if (error?.retryAt) {
    const seconds = Math.max(1, Math.ceil((error.retryAt - Date.now()) / 1000));
    return "Store is busy right now. Try again in " +
      (seconds > 60 ? Math.ceil(seconds / 60) + " min." : seconds + " sec.");
  }
  if (classifyReadFailure(error) === "offline") return "You're offline. Check your internet connection.";
  if (classifyReadFailure(error) === "timeout") return "The store is taking longer to respond. Please try again.";
  return "We couldn't load fresh products right now. Please try again.";
}
