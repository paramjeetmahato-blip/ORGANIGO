"use strict";

const { isCheckoutTraffic } = require("./checkoutTraffic");

// Only the exact, unauthenticated public storefront reads get a separate
// budget. A client cannot move admin, OTP, mutations, or checkout into it.
const PUBLIC_READS = new Set([
  "/products", "/products/partners", "/categories", "/delivery-settings", "/branding"
]);

function apiRateLane(req) {
  if (isCheckoutTraffic(req)) return "checkout";
  const path = req.path.toLowerCase().replace(/\/+$/, "");
  if (["GET", "HEAD"].includes(req.method) &&
      !req.get("Authorization") && PUBLIC_READS.has(path)) return "public";
  return "general";
}

function proxyHops(env) {
  const hops = Number(env.TRUST_PROXY_HOPS ?? (env.RENDER ? 1 : 0));
  if (!Number.isInteger(hops) || hops < 0 || hops > 5) {
    throw new Error("Invalid TRUST_PROXY_HOPS");
  }
  return hops;
}
module.exports = { apiRateLane, proxyHops };
