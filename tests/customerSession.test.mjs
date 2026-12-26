import test from "node:test";
import assert from "node:assert/strict";

const sid = "12345678-1234-1234-1234-123456789abc";
const customer = { id: "abc", role: "customer", name: "Test" };
const bearer = (id = sid, exp = Date.now() / 1000 + 86400) =>
  "header." + Buffer.from(JSON.stringify({ sid: id, exp })).toString("base64url") + ".signature";

class Storage {
  #values = new Map();
  getItem(key) { return this.#values.get(key) ?? null; }
  setItem(key, value) { this.#values.set(key, String(value)); }
  removeItem(key) { this.#values.delete(key); }
  clear() { this.#values.clear(); }
}

let run = 0;
async function setup() {
  globalThis.sessionStorage = new Storage();
  globalThis.localStorage = new Storage();
  globalThis.window = new EventTarget();
  window.location = { pathname: "/shop" };
  window.setInterval = () => 1;
  globalThis.document = new EventTarget();
  document.visibilityState = "visible";
  globalThis.fetch = async () => { throw new Error("Unexpected request"); };
  return import("../src/utils/auth.js?test=" + ++run);
}

const response = (status, data) => new Response(JSON.stringify(data), {
  status, headers: { "Content-Type": "application/json" }
});

test("login saves a tab token and only a non-secret persistent marker", async () => {
  const auth = await setup();
  globalThis.fetch = async (url, options) => {
    assert.equal(url, "/api/auth/customer-session/start");
    assert.equal(options.credentials, "same-origin");
    assert.equal(options.headers["X-Organigo-Session"], "1");
    assert.equal(JSON.parse(options.body).grant, "one-use");
    return response(200, { success: true, token: bearer(), user: customer, sessionId: sid });
  };
  assert.equal(await auth.startCustomerSession({ token: "legacy", user: customer, sessionGrant: "one-use" }), true);
  assert.equal(auth.getUser().role, "customer");
  assert.equal(localStorage.getItem("organigoToken"), null);
  assert.equal(localStorage.getItem("organigoUser"), null);
  assert.equal(localStorage.getItem("organigoCustomerSessionState"), sid);
});

test("new browser tab restores the customer through the cookie endpoint", async () => {
  const auth = await setup();
  localStorage.setItem("organigoCustomerSessionState", sid);
  globalThis.fetch = async url => {
    assert.equal(url, "/api/auth/customer-session/refresh");
    return response(200, { success: true, token: bearer(), user: customer, sessionId: sid });
  };
  assert.equal(await auth.initializeCustomerSession(), "restored");
  assert.equal(auth.getUser().role, "customer");
  assert.ok(auth.getToken());
});

test("429 and 503 preserve the stored customer session", async () => {
  const auth = await setup();
  localStorage.setItem("organigoCustomerSessionState", sid);
  auth.saveSession(bearer(sid, Date.now() / 1000 - 10), customer);
  const previous = auth.getToken();
  for (const status of [429, 503]) {
    globalThis.fetch = async () => response(status, { success: false });
    assert.equal(await auth.restoreCustomerSession({ force: true }), "unavailable");
    assert.equal(auth.getToken(), previous);
    assert.equal(localStorage.getItem("organigoCustomerSessionState"), sid);
  }
});

test("confirmed revoked cookie clears the tab; admin remains independent", async () => {
  const auth = await setup();
  localStorage.setItem("organigoCustomerSessionState", sid);
  auth.saveSession(bearer(), customer);
  globalThis.fetch = async () => response(401, { code: "CUSTOMER_SESSION_INVALID" });
  assert.equal(await auth.restoreCustomerSession({ force: true }), "signed-out");
  assert.equal(auth.getToken(), null);
  assert.equal(localStorage.getItem("organigoCustomerSessionState"), "signed-out");

  localStorage.setItem("organigoCustomerSessionState", sid);
  auth.saveSession("admin-token", { role: "superadmin", id: "owner" });
  assert.equal(await auth.restoreCustomerSession(), "unavailable");
  auth.clearSession();
  assert.equal(localStorage.getItem("organigoCustomerSessionState"), sid);
});

test("manual customer logout removes the tab token and revokes the matching cookie", async () => {
  const auth = await setup();
  localStorage.setItem("organigoCustomerSessionState", sid);
  auth.saveSession(bearer(), customer);
  let called = false;
  globalThis.fetch = async (url, options) => {
    assert.equal(url, "/api/auth/customer-session/logout");
    assert.equal(JSON.parse(options.body).sessionId, sid);
    called = true;
    return new Response(null, { status: 204 });
  };
  auth.clearSession();
  assert.equal(auth.getToken(), null);
  assert.equal(called, true);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(localStorage.getItem("organigoCustomerSessionState"), "signed-out");
});

test("late refresh cannot restore a session after local logout", async () => {
  const auth = await setup();
  localStorage.setItem("organigoCustomerSessionState", sid);
  auth.saveSession(bearer(), customer);
  let complete;
  globalThis.fetch = (url) => url.endsWith("refresh")
    ? new Promise(resolve => { complete = resolve; })
    : Promise.resolve(new Response(null, { status: 204 }));
  const pending = auth.restoreCustomerSession({ force: true });
  auth.clearSession();
  complete(response(200, { success: true, token: bearer(), user: customer, sessionId: sid }));
  assert.equal(await pending, "unavailable");
  assert.equal(auth.getToken(), null);
});
