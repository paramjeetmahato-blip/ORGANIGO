const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const origins = require("../config/browserOrigins");

async function fixture(t, env) {
  const app = express();
  app.use(origins(env));
  app.post("/", (_, res) => res.sendStatus(201));
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await require("node:events").once(server, "listening");
  return (origin, method="POST") => fetch("http://127.0.0.1:"+server.address().port, {
    method, headers: origin ? { origin, "Access-Control-Request-Headers":"authorization,x-delivery-lat" } : {}
  });
}
test("restrict production browser writes and preserve native clients", async t => {
  const trusted = "https://shop.example";
  const call = await fixture(t,{NODE_ENV:"production", CORS_ORIGINS:trusted});
  for (const value of ["null",trusted+".invalid","https://localhost:5173","http://shop.example"]) {
    const denied = await call(value);
    assert.equal(denied.status,403);
    assert.equal(denied.headers.get("access-control-allow-origin"),null);
  }
  const preflight = await call(trusted,"OPTIONS");
  assert.equal(preflight.status,204);
  assert.equal(preflight.headers.get("access-control-allow-origin"),trusted);
  assert.match(preflight.headers.get("access-control-allow-headers"),/authorization/);
  assert.equal((await call(trusted)).status,201);
  assert.equal((await call()).status,201);
});
test("reject wildcards, paths and HTTP configuration", () => {
  for (const CORS_ORIGINS of ["*", "https://*.example", "https://shop.example/path","http://example.com"])
    assert.throws(()=>origins({CORS_ORIGINS}));
});
test("loopback access is local only", async t => {
  const call = await fixture(t,{NODE_ENV:"development"});
  assert.equal((await call("https://localhost:5173")).status,201);
  assert.equal((await call("https://localhost.example")).status,403);
  const hosted = await fixture(t,{RENDER:"true"});
  assert.equal((await hosted("https://localhost:5173")).status,403);
});
