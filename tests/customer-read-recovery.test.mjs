import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, copyFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { classifyReadFailure, makePublicReadGate, shouldRetryRead } from "../src/services/publicReadGate.mjs";

test("read classification distinguishes timeout, cancellation and network", () => {
  assert.equal(classifyReadFailure(new TypeError()), "network");
  assert.equal(classifyReadFailure(new DOMException("", "TimeoutError")), "timeout");
  assert.equal(classifyReadFailure(new DOMException("", "AbortError")), "cancelled");
  assert.equal(shouldRetryRead(new DOMException("", "AbortError"), 0), false);
  assert.equal(shouldRetryRead(new TypeError(), 1), false);
  assert.equal(shouldRetryRead({status: 401}, 0), false);
});

test("shared cooldown respects server Retry-After", () => {
  let now = 1000;
  const gate = makePublicReadGate(() => now);
  gate.observe(new Response(null, {status:429, headers:{"Retry-After":"7"}}));
  assert.throws(() => gate.check(), e => e.status === 429 && e.retryAt === 8000);
  now = 8000;
  assert.doesNotThrow(() => gate.check());
});

// Isolated copy of the actual service. Only bundler-dependent context imports
// are replaced by test stubs; fetch, cache, retry and gate code are unchanged.
test("catalogue read deduplicates, isolates scopes, retries once and honors cooldown", async () => {
  const dir = await mkdtemp(join(tmpdir(), "organigo-reads-"));
  const originalFetch = globalThis.fetch;
  try {
    const source = await readFile(new URL("../src/services/productApi.js", import.meta.url), "utf8");
    await writeFile(join(dir, "productApi.mjs"), source
      .replace('from "../utils/deliveryZones"', 'from "./context.mjs"')
      .replace('from "./api"', 'from "./api.mjs"')
      .replace('from "../utils/storeCatalog"', 'from "./context.mjs"'));
    await writeFile(join(dir, "context.mjs"), 'export const catalogHeaders=()=>globalThis.__testScope||{}; export const catalogEvent="test", catalogKey="test";');
    await writeFile(join(dir, "api.mjs"), 'export default "https://test.invalid";');
    await copyFile(new URL("../src/services/publicReadGate.mjs", import.meta.url), join(dir, "publicReadGate.mjs"));
    const api = await import(pathToFileURL(join(dir, "productApi.mjs")));
    let calls = 0;
    globalThis.fetch = async () => { calls++; return Response.json([{id:String(calls)}]); };
    const one = api.fetchPublicProducts();
    const two = api.fetchPublicProducts();
    assert.equal(one, two);
    assert.deepEqual(await one, [{id:"1"}]);
    assert.deepEqual(await api.fetchPublicProducts(), [{id:"1"}]);
    assert.equal(calls, 1);
    globalThis.__testScope = {"X-Delivery-Lat":"22.5"};
    assert.deepEqual(await api.fetchPublicProducts(), [{id:"2"}]);
    assert.equal(calls, 2);
    assert.deepEqual(await api.fetchPublicProducts("seller-a"), [{id:"3"}]);
    assert.equal(calls, 3);
    globalThis.fetch = async () => {
      calls++;
      if (calls === 4) return new Response(null, {status:502});
      return Response.json([{id:"recovered"}]);
    };
    assert.deepEqual(await api.fetchPublicProducts(null, {force:true}), [{id:"recovered"}]);
    assert.equal(calls, 5);
    globalThis.fetch = async () => {
      calls++;
      return new Response(null, {status:429,headers:{"Retry-After":"30"}});
    };
    await assert.rejects(api.fetchPublicProducts(null, {force:true}), e => e.status === 429 && Boolean(e.retryAt));
    await assert.rejects(api.fetchPublicMetadata("/categories"), e => e.status === 429);
    assert.equal(calls, 6);
  } finally {
    globalThis.fetch=originalFetch;
    delete globalThis.__testScope;
    await rm(dir, {recursive:true,force:true});
  }
});
