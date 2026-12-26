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

export function storefrontError(error) {
  if (error?.retryAt) {
    const seconds = Math.max(1, Math.ceil((error.retryAt - Date.now()) / 1000));
    return "Store is busy right now. Try again in " +
      (seconds > 60 ? Math.ceil(seconds / 60) + " min." : seconds + " sec.");
  }
  return "We couldn't load fresh products right now. Please try again.";
}
