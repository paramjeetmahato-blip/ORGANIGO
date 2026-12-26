import test from "node:test";
import assert from "node:assert/strict";
import { makePublicReadGate, retryDelay } from "../src/services/publicReadGate.mjs";

test("retry delay understands seconds and HTTP date", () => {
  assert.equal(retryDelay("30", 0, 60000), 30000);
  assert.equal(retryDelay("Thu, 01 Jan 1970 00:01:00 GMT", 0, 60000), 60000);
  assert.equal(retryDelay(null, 0, 60000), 60000);
});
test("429 cooldown blocks all public reads until retry-after", () => {
  let now = 1000;
  const gate = makePublicReadGate(() => now);
  gate.observe({ status: 429, headers: new Headers({ "Retry-After": "30" }) });
  assert.throws(gate.check, { status: 429, retryAt: 31000 });
  now = 30999;
  assert.throws(gate.check, { status: 429 });
  now = 31000;
  assert.doesNotThrow(gate.check);
});
test("503 honors retry-after, other failures do not block unrelated reads", () => {
  let now = 1000;
  const gate = makePublicReadGate(() => now);
  gate.observe({ status: 502, headers: new Headers() });
  assert.doesNotThrow(gate.check);
  gate.observe({ status: 503, headers: new Headers({ "Retry-After": "5" }) });
  assert.throws(gate.check, { status: 503 });
  now = 6000;
  assert.doesNotThrow(gate.check);
});
