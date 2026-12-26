const test = require("node:test");
const assert = require("node:assert/strict");
const { apiRateLane, proxyHops } = require("../utils/apiRatePolicy");

const request = (method, path, authorized = false) => ({
  method, path, get: name => name === "Authorization" && authorized ? "Bearer token" : undefined
});

test("public storefront reads do not spend the general or checkout budget", () => {
  for (const path of ["/products", "/products/partners", "/categories", "/delivery-settings/", "/branding"])
    assert.equal(apiRateLane(request("GET", path)), "public");
  assert.equal(apiRateLane(request("HEAD", "/products")), "public");
});

test("mutations, protected reads and authentication stay in the general lane", () => {
  for (const [method, path] of [
    ["GET", "/products/admin"], ["GET", "/products/foo"], ["GET", "/categories/admin"],
    ["POST", "/products"], ["PATCH", "/delivery-settings"], ["POST", "/auth/verify-customer-login-otp"],
    ["POST", "/auth/customer-session/refresh"], ["GET", "/customer/profile"]
  ]) assert.equal(apiRateLane(request(method, path)), "general");
  assert.equal(apiRateLane(request("GET", "/products", true)), "general");
});

test("checkout recovery and submit stay isolated", () => {
  for (const [method,path] of [["POST","/orders"], ["GET","/orders/checkout-capabilities"], ["GET","/orders/checkout-status/key"], ["POST","/orders/checkout-close/key"]])
    assert.equal(apiRateLane(request(method,path)), "checkout");
});

test("trust only the immediate Render proxy by default; local is untrusted", () => {
  assert.equal(proxyHops({}), 0);
  assert.equal(proxyHops({ RENDER: "true" }), 1);
  assert.equal(proxyHops({ RENDER: "true", TRUST_PROXY_HOPS: "2" }), 2);
  assert.throws(() => proxyHops({ TRUST_PROXY_HOPS: "true" }));
  assert.throws(() => proxyHops({ TRUST_PROXY_HOPS: "-1" }));
});

test("the one-hop setting does not trust a client-supplied prefix", async t => {
  const express = require("express");
  const app = express();
  app.set("trust proxy", proxyHops({ RENDER: "true" }));
  app.get("/", (req, res) => res.json({ ip: req.ip }));
  const server = await new Promise(resolve => {
    const listener = app.listen(0, "127.0.0.1", () => resolve(listener));
  });
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = "http://127.0.0.1:" + server.address().port;
  const response = await fetch(url, { headers: { "X-Forwarded-For": "198.51.100.20, 192.0.2.15" } });
  assert.equal((await response.json()).ip, "192.0.2.15");
});
