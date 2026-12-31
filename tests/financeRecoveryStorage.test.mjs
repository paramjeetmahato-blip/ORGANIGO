import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  PENDING_UNAVAILABLE, readPending, claimPending, releasePending
} from "../src/admin/features/finance/utils/pendingTransaction.js";

const company = "1234567890abcdef12345678";
const other = "1234567890abcdef12345679";

function environment() {
  const data = new Map();
  let tail = Promise.resolve();
  const env = {
    localStorage: {
      getItem: key => data.get(key) ?? null,
      setItem: (key, value) => data.set(key, value),
      removeItem: key => data.delete(key)
    },
    navigator: { locks: { request(_name, _options, run) {
      const result = tail.then(run);
      tail = result.catch(() => {});
      return result;
    }}}
  };
  return { env, data };
}

test("Only company binding and opaque request key persist", async () => {
  const { env, data } = environment();
  const key = randomUUID();
  await claimPending(company, key, env);
  assert.deepEqual([...data], [["organigo.finance.pending.v1." + company, key]]);
  assert.equal(readPending(company, env), key);
  assert.equal(readPending(other, env), "");
  assert.equal(await releasePending(company, key, env), true);
  assert.equal(readPending(company, env), "");
});

test("Concurrent claims cannot overwrite an unresolved key", async () => {
  const { env } = environment();
  const a = randomUUID(), b = randomUUID();
  const result = await Promise.allSettled([claimPending(company, a, env), claimPending(company, b, env)]);
  assert.equal(result[0].status, "fulfilled");
  assert.equal(result[1].status, "rejected");
  assert.equal(readPending(company, env), a);
});

test("Stale result cannot clear a newer request", async () => {
  const { env } = environment();
  const a = randomUUID(), b = randomUUID();
  await claimPending(company, a, env);
  await releasePending(company, a, env);
  await claimPending(company, b, env);
  assert.equal(await releasePending(company, a, env), false);
  assert.equal(readPending(company, env), b);
});

test("Storage denied, corrupt or unavailable is fail-closed", async () => {
  const { env, data } = environment();
  const key = randomUUID();
  data.set("organigo.finance.pending.v1." + company, "not-a-uuid");
  assert.equal(readPending(company, env), PENDING_UNAVAILABLE);
  await assert.rejects(claimPending(company, key, env), /unavailable or invalid/);
  await assert.rejects(releasePending(company, key, env), /unavailable or invalid/);
  const denied = { ...env, localStorage: { getItem() { throw Error("denied"); } } };
  assert.equal(readPending(company, denied), PENDING_UNAVAILABLE);
  await assert.rejects(claimPending(company, key, denied), /unavailable or invalid/);
  await assert.rejects(claimPending(company, key, { ...env, navigator: {} }), /Web Locks/);
});

test("Different company bindings do not overwrite each other", async () => {
  const { env } = environment();
  const a = randomUUID(), b = randomUUID();
  await claimPending(company, a, env);
  await claimPending(other, b, env);
  assert.equal(readPending(company, env), a);
  assert.equal(readPending(other, env), b);
});
