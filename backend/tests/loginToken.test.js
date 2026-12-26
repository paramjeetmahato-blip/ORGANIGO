const test = require("node:test");
const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");
const { createLoginToken } = require("../utils/loginToken");

const secret = "isolated-test-secret";

for (const role of ["superadmin", "admin", "customer", "rider"]) {
  test(role + " token has correct expiry and algorithm", () => {
    const token = createLoginToken(
      { _id: "test-user", role },
      secret
    );

    const decoded = jwt.verify(token, secret, {
      algorithms: ["HS256"],
    });

    assert.equal(decoded.role, role);
    assert.equal(decoded.userId, "test-user");
    assert.equal(
      decoded.exp - decoded.iat,
      ({ superadmin: 28800, admin: 28800, customer: 604800, rider: 43200 })[role]
    );
    assert.equal(
      jwt.decode(token, { complete: true }).header.alg,
      "HS256"
    );
  });
}

test("Unknown role never receives a login token", () => {
  assert.throws(() => createLoginToken({ _id: "test-user", role: "unknown" }, secret), /Unknown login role/);
});
