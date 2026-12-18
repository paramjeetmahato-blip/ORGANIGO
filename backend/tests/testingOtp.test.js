const test = require("node:test");
const assert = require("node:assert/strict");
const enabled = require("../config/testingOtp");

test("Developer OTP requires explicit test runtime, database and opt-in", () => {
  for (const NODE_ENV of ["production", undefined, "staging", "test", "development"]) {
    const env = { NODE_ENV, OTP_DEV_MODE: "true" };
    assert.equal(enabled("organigo_testing", env), ["test", "development"].includes(NODE_ENV));
    assert.equal(enabled("other", env), false);
    assert.equal(enabled("organigo_testing", { NODE_ENV }), false);
  }
});
