const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");


process.env.JWT_SECRET = crypto.randomBytes(32).toString("hex");

const User = require("../models/User");
const AdminSession = require("../models/AdminSession");
const { protect } = require("../middleware/auth");
const { createLoginToken } = require("../utils/loginToken");

const userId = "507f1f77bcf86cd799439011";
const sessionId = "a".repeat(64);

async function request(t, options = {}) {
  const role = options.role || "superadmin";

  const user = {
    _id: userId,
    role,
    isActive: options.isActive !== false,
    name: "Test User",
    staffAccessMode: options.staffAccessMode,
    passwordChangedAt: options.passwordChangedAt
  };

  t.mock.method(User, "findById", () => ({
    select: async () => user
  }));

  let sessionChecks = 0;

  t.mock.method(AdminSession, "updateOne", async () => {
    sessionChecks++;

    if (options.databaseError) {
      throw new Error("Simulated database failure");
    }

    return {
      matchedCount: options.validSession === false ? 0 : 1
    };
  });

  const token = createLoginToken(
    {
      _id: userId,
      role: options.tokenRole || role,
      passwordChangedAt: options.tokenPasswordChangedAt
    },
    process.env.JWT_SECRET,
    options.legacy ? undefined : sessionId,
    options.legacy ? undefined :
      (options.tokenRole || role) === "superadmin" ? "super-admin" :
      (options.tokenRole || role) === "admin" ? "operations" : undefined
  );

  const req = {
    headers: {
      authorization: "Bearer " + token
    }
  };

  const res = {
    code: 200,
    status(code) {
      this.code = code;
      return this;
    },
    json(data) {
      this.data = data;
      return this;
    }
  };

  let allowed = false;

  await protect(req, res, () => {
    allowed = true;
  });

  return {
    allowed,
    code: res.code,
    sessionChecks,
    user: req.user
  };
}

test("Valid Super Admin session grants access", async t => {
  const result = await request(t);
  assert.equal(result.allowed, true);
  assert.equal(result.sessionChecks, 1);
  assert.equal(result.user.sessionId, sessionId);
});

test("Legacy Super Admin token is rejected", async t => {
  const result = await request(t, { legacy: true });
  assert.equal(result.allowed, false);
  assert.equal(result.code, 401);
  assert.equal(result.sessionChecks, 0);
});

test("Invalid Super Admin session is rejected", async t => {
  const result = await request(t, {
    validSession: false
  });

  assert.equal(result.allowed, false);
  assert.equal(result.code, 401);
});

test("Database failure blocks Super Admin access", async t => {
  const result = await request(t, {
    databaseError: true
  });

  assert.equal(result.allowed, false);
  assert.equal(result.code, 401);
});

test("Inactive Super Admin is rejected", async t => {
  const result = await request(t, {
    isActive: false
  });

  assert.equal(result.allowed, false);
  assert.equal(result.code, 401);
});

test("Changed database role invalidates token", async t => {
  const result = await request(t, {
    role: "admin",
    tokenRole: "superadmin"
  });

  assert.equal(result.allowed, false);
  assert.equal(result.code, 401);
});

for (const role of ["customer", "rider"]) {
  test(role + " authentication remains compatible", async t => {
    const result = await request(t, {
      role,
      legacy: true
    });

    assert.equal(result.allowed, true);
    assert.equal(result.sessionChecks, 0);
  });
}


test("Password version mismatch blocks access", async t => {
  const result = await request(t, {
    passwordChangedAt: new Date("2026-12-22T05:00:00.500Z"),
    tokenPasswordChangedAt: new Date("2026-12-21T05:00:00.000Z")
  });

  assert.equal(result.allowed, false);
  assert.equal(result.code, 401);
  assert.equal(result.sessionChecks, 0);
});

test("Matching password version permits fresh login", async t => {
  const changedAt = new Date("2026-12-22T05:00:00.500Z");

  const result = await request(t, {
    passwordChangedAt: changedAt,
    tokenPasswordChangedAt: changedAt
  });

  assert.equal(result.allowed, true);
  assert.equal(result.sessionChecks, 1);
});

test("Password version detects same-second password changes", async t => {
  const result = await request(t, {
    passwordChangedAt: new Date("2026-12-22T05:00:00.900Z"),
    tokenPasswordChangedAt: new Date("2026-12-22T05:00:00.100Z")
  });

  assert.equal(result.allowed, false);
  assert.equal(result.code, 401);
  assert.equal(result.sessionChecks, 0);
});

test("Token issued before first password change is rejected", async t => {
  const result = await request(t, {
    passwordChangedAt: new Date("2026-12-22T05:00:00.500Z")
  });

  assert.equal(result.allowed, false);
  assert.equal(result.code, 401);
});

test("Customer password version behavior remains unchanged", async t => {
  const result = await request(t, {
    role: "customer",
    passwordChangedAt: new Date("2026-12-22T05:00:00.500Z")
  });

  assert.equal(result.allowed, true);
  assert.equal(result.sessionChecks, 0);
});


test("Valid Operations Admin session grants access", async t => {
  const result = await request(t, {role:"admin"});
  assert.equal(result.allowed,true);
  assert.equal(result.sessionChecks,1);
  assert.equal(result.user.portal,"operations");
});

test("Legacy Operations Admin token is rejected", async t => {
  const result = await request(t, {role:"admin",legacy:true});
  assert.equal(result.allowed,false);
  assert.equal(result.code,401);
});

test("Revoked Operations Admin session is rejected", async t => {
  const result = await request(t, {role:"admin",validSession:false});
  assert.equal(result.allowed,false);
  assert.equal(result.code,401);
});

test("Operations Admin password change invalidates token", async t => {
  const result = await request(t, {
    role:"admin",
    passwordChangedAt:new Date("2026-12-22T05:00:00.500Z")
  });
  assert.equal(result.allowed,false);
  assert.equal(result.code,401);
});

test("Operations Admin database failure blocks access", async t => {
  const result = await request(t, {role:"admin",databaseError:true});
  assert.equal(result.allowed,false);
  assert.equal(result.code,401);
});

test("Manager identity comes from database", async t => {
  const result = await request(t,{
    role:"admin",
    staffAccessMode:"CITY_MANAGED"
  });

  assert.equal(result.allowed,true);
  assert.equal(result.user.staffAccessMode,"CITY_MANAGED");
});
