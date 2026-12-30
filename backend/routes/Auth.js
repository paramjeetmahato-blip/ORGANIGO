const { resolvePortalRole } = require("../utils/adminPortalPolicy");
const testingOtp = require("../config/testingOtp");
const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const totp = require("../config/adminTotp");
const { rateLimit } = require("express-rate-limit");

const User = require("../models/User");
const SignupOTP = require("../models/SignupOTP");
const testerSessionValid = require("../middleware/testerSessionValid");

const router = express.Router();
router.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
throw new Error("JWT_SECRET is missing in .env file");
}

// =====================================
// 1. AUTHENTICATION RATE LIMITERS
// =====================================

const signupLimiter = rateLimit({
windowMs: 15 * 60 * 1000,
limit: 3,
standardHeaders: "draft-8",
legacyHeaders: false,
message: {
success: false,
message: "Too many signup requests. Try again after 15 minutes.",
},
});

const otpVerifyLimiter = rateLimit({
windowMs: 15 * 60 * 1000,
limit: 10,
standardHeaders: "draft-8",
legacyHeaders: false,
message: {
success: false,
message: "Too many OTP verification attempts. Try again later.",
},
});

const loginLimiter = rateLimit({
windowMs: 15 * 60 * 1000,
limit: 10,
standardHeaders: "draft-8",
legacyHeaders: false,
message: {
success: false,
message: "Too many login attempts. Try again later.",
},
});

const otpRequestLimiter = rateLimit({
windowMs: 15 * 60 * 1000,
limit: 3,
standardHeaders: "draft-8",
legacyHeaders: false,
message: {
success: false,
message: "Too many OTP requests. Try again later.",
},
});

const passwordResetLimiter = rateLimit({
windowMs: 15 * 60 * 1000,
limit: 5,
standardHeaders: "draft-8",
legacyHeaders: false,
message: {
success: false,
message: "Too many password reset attempts. Try again later.",
},
});

// =====================================
// 2. COMMON HELPERS
// =====================================

const generateCustomerOTP = () => crypto.randomInt(1000, 10000).toString();
const validCustomerOTP = value => typeof value === "string" && /^[0-9]{4}$/.test(value);

const generateOTP = () => {
return crypto.randomInt(100000, 1000000).toString();
};

const hashOTP = (otp) => {
return crypto
.createHmac("sha256", JWT_SECRET)
.update(otp)
.digest("hex");
};

const compareOTP = (otp, storedHash) => {
const submittedHash = Buffer.from(hashOTP(otp), "hex");
const savedHash = Buffer.from(storedHash, "hex");

return (
submittedHash.length === savedHash.length &&
crypto.timingSafeEqual(submittedHash, savedHash)
);
};

const { createLoginToken } = require("../utils/loginToken");
const { createSessionGrant } = require("../utils/customerSessionService");
router.use("/customer-session", require("./customerSession"));
const { createAdminSession } = require("../utils/adminSessionService");

// ADMIN_LOGIN_AUDIT_V1

const {
  recordSecurityEvent
} = require("../utils/securityAuditService");

async function auditAdminLogin(
  req,
  user,
  event,
  outcome,
  reasonCode = ""
) {
  if (user?.role !== "superadmin") return;

  await recordSecurityEvent({
    actorId: user._id,
    actorRole: "superadmin",
    event,
    outcome,
    severity: outcome === "SUCCESS" ? "INFO" : "WARNING",
    reasonCode
  }, req);
}


const createToken = user => createLoginToken(user, JWT_SECRET);

async function createAdminLoginToken(
  user, req, portal = "super-admin"
) {
  const sessionId = await createAdminSession(user, req, portal);
  return createLoginToken(user, JWT_SECRET, sessionId, portal);
}

// New customer profile verification token
const createCustomerProfileToken = (phone) => {
return jwt.sign(
{
phone,
purpose: "customer-profile-setup",
},
JWT_SECRET,
{ expiresIn: "10m" }
);
};

const canDisplayLocalOtp = () => (
testingOtp(User.db.name) &&
!process.env.TEST_LOGIN_KEY
);

const sendOTPResponse = (res, otp, message) => {
const response = {
success: true,
message,
};

if (canDisplayLocalOtp()) {
response.devOtp = otp;
}

return res.json(response);
};

// =====================================
// 3. VALIDATION HELPERS
// =====================================

const validName = (name) => {
if (typeof name !== "string") return false;

const clean = name.trim().replace(/\s+/g, " ");

if (clean.length < 3 || clean.length > 50) {
return false;
}

const namePattern =
/^[\p{L}\p{M}]+(?:[ '\u2019-][\p{L}\p{M}]+)*$/u;

if (!namePattern.test(clean)) {
return false;
}

const blockedNames = [
"demo",
"test",
"testing",
"guest",
"unknown",
];

return !blockedNames.includes(clean.toLowerCase());
};

const cleanName = (name) => {
return name.trim().replace(/\s+/g, " ");
};

const validPhone = (phone) => {
return typeof phone === "string" && /^[6-9]\d{9}$/.test(phone);
};

const validOTP = (otp) => {
return typeof otp === "string" && /^\d{6}$/.test(otp);
};

const clearOTP = (user) => {
user.otpHash = null;
user.otpExpiresAt = null;
user.otpPurpose = null;
user.otpAttempts = 0;
};

// =====================================
// 4. CUSTOMER SIGNUP - REQUEST OTP
// =====================================

router.post(
"/request-signup-otp",
signupLimiter,
async (req, res) => {
try {
const { name, phone, email, password } = req.body;

  if (!validName(name)) {
    return res.status(400).json({
      success: false,
      message:
        "Please enter a valid name. Name must contain 3 to 50 letters.",
    });
  }

  if (!validPhone(phone) || typeof password !== "string" || !password) {
    return res.status(400).json({
      success: false,
      message: "Valid phone and password are required.",
    });
  }

  if (password.length < 6) {
    return res.status(400).json({
      success: false,
      message: "Password must contain at least 6 characters.",
    });
  }

  const existingUser = await User.findOne({ phone });

  if (existingUser) {
    return res.status(409).json({
      success: false,
      message: "Mobile number is already registered.",
    });
  }

  const existingOTP = await SignupOTP.findOne({
    phone,
    purpose: "signup",
  });

  if (
    existingOTP &&
    Date.now() - existingOTP.otpLastSentAt.getTime() < 60000
  ) {
    return res.status(429).json({
      success: false,
      message: "Please wait 60 seconds before requesting another OTP.",
    });
  }

  const otp = generateCustomerOTP();
  const passwordHash = await bcrypt.hash(password, 12);

  await SignupOTP.findOneAndUpdate(
    { phone },
    {
      name: cleanName(name),
      phone,
      email: email || undefined,
      passwordHash,
      purpose: "signup",
      otpHash: hashOTP(otp),
      otpExpiresAt: new Date(Date.now() + 5 * 60 * 1000),
      otpAttempts: 0,
      otpLastSentAt: new Date(),
    },
    {
      upsert: true,
      returnDocument: "after",
      runValidators: true,
      setDefaultsOnInsert: true,
    }
  );

  return sendOTPResponse(
    res,
    otp,
    "Signup OTP generated successfully."
  );
} catch (error) {
  console.error("Signup OTP Error:", error);

  return res.status(500).json({
    success: false,
    message: "Unable to generate signup OTP.",
  });
}

}
);

// =====================================
// 5. CUSTOMER SIGNUP - VERIFY OTP
// =====================================

router.post(
"/verify-signup-otp",
otpVerifyLimiter,
async (req, res) => {
try {
const { phone, otp } = req.body;

  if (!validPhone(phone) || !validCustomerOTP(otp)) {
    return res.status(400).json({
      success: false,
      message: "Invalid phone number or OTP.",
    });
  }

  const pending = await SignupOTP.findOne({
    phone,
    purpose: "signup",
  });

  if (!pending) {
    return res.status(404).json({
      success: false,
      message: "Signup request not found. Please register again.",
    });
  }

  if (!validName(pending.name)) {
    await SignupOTP.deleteOne({ _id: pending._id });

    return res.status(400).json({
      success: false,
      message: "Invalid customer name. Please register again.",
    });
  }

  if (pending.otpExpiresAt < new Date()) {
    await SignupOTP.deleteOne({ _id: pending._id });

    return res.status(400).json({
      success: false,
      message: "OTP expired. Please register again.",
    });
  }

  if (pending.otpAttempts >= 5) {
    await SignupOTP.deleteOne({ _id: pending._id });

    return res.status(429).json({
      success: false,
      message: "Too many incorrect attempts. Please register again.",
    });
  }

  if (!compareOTP(otp, pending.otpHash)) {
    await SignupOTP.updateOne({
      _id: pending._id, otpHash: pending.otpHash, otpAttempts: { $lt: 5 }
    }, { $inc: { otpAttempts: 1 } });

    return res.status(400).json({
      success: false,
      message: "Incorrect OTP.",
    });
  }

  const existingUser = await User.findOne({ phone });

  if (existingUser) {
    await SignupOTP.deleteOne({ _id: pending._id });

    return res.status(409).json({
      success: false,
      message: "Mobile number is already registered.",
    });
  }

  await User.create({
    name: cleanName(pending.name),
    phone: pending.phone,
    email: pending.email || undefined,
    password: pending.passwordHash,
    role: "customer",
  });

  await SignupOTP.deleteOne({ _id: pending._id });

  return res.status(201).json({
    success: true,
    message: "Account created successfully. Please login.",
  });
} catch (error) {
  console.error("Signup Verification Error:", error);

  return res.status(500).json({
    success: false,
    message: "Unable to verify signup OTP.",
  });
}

}
);

// =====================================
// 6. CUSTOMER PASSWORDLESS OTP LOGIN
// =====================================

// Private invitations are independent of SMS and only available in the sandbox.
const testerEnabled = () => Boolean(testingOtp(User.db.name) && process.env.TEST_LOGIN_KEY?.length >= 32);
const testerCodes = () => User.db.collection("tester_invites");
const digestCode = code => crypto.createHmac("sha256", process.env.TEST_LOGIN_KEY)
  .update("tester-v1:" + code).digest("hex");
const denyTester = res => res.status(403).json({ message: "Check your number or request a new invitation link." });

router.get("/tester-mode", (req, res) => {
  res.set("Cache-Control", "no-store").json({ enabled: testerEnabled() });
});

router.post("/tester-invite", loginLimiter, async (req, res) => {
  res.set("Cache-Control", "no-store");
  const ownerKey = req.body?.ownerKey;
  if (!testerEnabled() || typeof ownerKey !== "string" ||
      Buffer.byteLength(ownerKey) !== Buffer.byteLength(process.env.TEST_LOGIN_KEY) ||
      !crypto.timingSafeEqual(Buffer.from(ownerKey), Buffer.from(process.env.TEST_LOGIN_KEY))) {
    return res.status(403).json({ message: "Check your private owner key." });
  }
  try {
    const code = crypto.randomBytes(15).toString("base64url");
    const expires = new Date(Date.now() + 30 * 86400000);
    await testerCodes().insertOne({ _id: digestCode(code), phone: null, expires, active: true });
    return res.json({ code, expires });
  } catch {
    return res.status(503).json({ message: "Could not create an invitation link." });
  }
});

router.post("/tester-login", loginLimiter, async (req, res) => {
  res.set("Cache-Control", "no-store");
  const { phone, code } = req.body || {};
  if (!testerEnabled() || !validPhone(phone) || typeof code !== "string" ||
      !/^[A-Za-z0-9_-]{20}$/.test(code)) return denyTester(res);
  return finishTesterLogin(res, phone, digestCode(code));
});

async function finishTesterLogin(res, phone, id, shared = false) {
  try {
    const account = await User.db.transaction(async session => {
      if (shared) {
        await testerCodes().updateOne({ _id: id }, { $setOnInsert: {
          phone, active: true, expires: new Date(Date.now() + 30 * 86400000)
        } }, { upsert: true, session });
      }
      // Claim and account creation commit together, even on concurrent first logins.
      const claim = await testerCodes().updateOne({
        _id: id, active: true, expires: { $gt: new Date() }, phone: { $in: [null, phone] }
      }, { $set: { phone } }, { session });
      if (!claim.matchedCount) throw new Error("INVITE_DENIED");
      const existing = await User.findOne({ phone }).select("+testerInvite").session(session);
      if (existing) {
        if (existing.role !== "customer" || !existing.isActive || existing.testerInvite !== id)
          throw new Error("INVITE_DENIED");
        return existing;
      }
      const [created] = await User.create([{
        phone, name: "Tester", role: "customer", testerInvite: id,
        password: await bcrypt.hash(crypto.randomBytes(32).toString("hex"), 12)
      }], { session });
      return created;
    });
    return res.json({ success: true, token: createToken(account), sessionGrant: createSessionGrant(account, JWT_SECRET),
      user: { id: account._id, phone, name: account.name, role: "customer", email: account.email } });
  } catch (error) {
    if (error.message === "INVITE_DENIED" || error.code === 11000) return denyTester(res);
    return res.status(503).json({ message: "Tester login unavailable. Please retry later." });
  }
}

// A link permits sandbox registration only. A random browser key guards repeat logins.
const shareDigest = "87de147056ecfc0bb9d402e3ebcd7b3b30fb63730e1d818656a5ddc41df24d04";
const sharedLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 60,
  message: { message: "Too many test requests. Please try later." }
});

// Public demo identities are confined to the testing database. Never look up a
// caller-supplied number here, even when a tester supplies one in the request.
router.post("/demo-customer/:step", sharedLimiter, async (req, res) => {
  res.set("Cache-Control", "no-store");
  const { device, otp } = req.body || {};
  if (!testerEnabled() || typeof device !== "string" || !/^[a-f0-9]{64}$/.test(device))
    return denyTester(res);
  const id = digestCode("demo-customer:" + device);
  const phone = "01" + (parseInt(id.slice(0, 12), 16) % 100000000).toString().padStart(8, "0");
  return sandboxOtp(res, req.params.step, phone, id, otp);
});

router.post("/shared-test/:step", sharedLimiter, async (req, res) => {
  res.set("Cache-Control", "no-store");
  const { phone, device, share, otp } = req.body || {};
  if (!testerEnabled() || typeof device !== "string" || !/^[a-f0-9]{64}$/.test(device) ||
      typeof share !== "string" || share.length !== 32) return denyTester(res);
  const digest = crypto.createHash("sha256").update(share).digest("hex");
  // The demo invitation is restricted to one synthetic customer, never a real number.
  if (phone === "0000000002") {
    if (digest !== "6b585245be98e9ccc5b199a5f02428fd7e41e5254cc66b1ddd8fb5da5869152c") return denyTester(res);
  } else if ((!validPhone(phone) && phone !== "0000000001") || digest !== shareDigest) {
    return denyTester(res);
  }
  const id = digestCode("browser:" + phone + ":" + device);
  return sandboxOtp(res, req.params.step, phone, id, otp);
});

// A returning tester must prove possession of the browser used for enrollment.
// Only the private shared-link route may enroll a new sandbox account.
async function returningTesterOtp(req, res, user, step) {
  res.set("Cache-Control", "no-store");
  const { phone, device, otp } = req.body;
  if (!testerEnabled() || typeof device !== "string" || !/^[a-f0-9]{64}$/.test(device) ||
      user.role !== "customer" || !user.isActive ||
      user.testerInvite !== digestCode("browser:" + phone + ":" + device) ||
      !(await testerSessionValid(user))) {
    return res.status(403).json({ message: "Use your original test browser and invitation link." });
  }
  return sandboxOtp(res, step, phone, user.testerInvite, otp);
}

async function sandboxOtp(res, step, phone, id, otp) {
  const filter = { phone: "sandbox:" + id, purpose: "login" };
  try {
    if (step === "request") {
      const user = await User.findOne({ phone }).select("+testerInvite");
      if (user && (user.role !== "customer" || !user.isActive || user.testerInvite !== id)) {
        return res.status(403).json({ message: "Use the original browser for this number or choose a different test number." });
      }
      const code = generateCustomerOTP();
      await SignupOTP.findOneAndUpdate(filter, { $set: {
        otpHash: hashOTP(code), otpAttempts: 0, otpLastSentAt: new Date(),
        otpExpiresAt: new Date(Date.now() + 300000)
      } }, { upsert: true, runValidators: true });
      return res.json({ success: true, devOtp: code, message: "Use the test OTP below." });
    }
    if (step !== "verify" || !validCustomerOTP(otp)) return denyTester(res);
    const pending = await SignupOTP.findOneAndDelete({
      ...filter, otpAttempts: { $lt: 5 }, otpHash: hashOTP(otp), otpExpiresAt: { $gt: new Date() }
    });
    if (!pending) {
      await SignupOTP.updateOne({
        ...filter, otpHash: { $ne: hashOTP(otp) }, otpAttempts: { $lt: 5 }, otpExpiresAt: { $gt: new Date() }
      }, { $inc: { otpAttempts: 1 } });
      return res.status(400).json({ message: "Incorrect, expired or locked test OTP. Request a new code after five attempts." });
    }
    return finishTesterLogin(res, phone, id, true);
  } catch {
    return res.status(503).json({ message: "Test service unavailable. Please try again." });
  }
}

// Synthetic number is invalid for real Indian mobile subscribers.
const TEST_PHONE = "0000000000";
const validCustomerLoginPhone = (phone) => validPhone(phone) || (
  phone === TEST_PHONE && testerEnabled()
);

// REQUEST CUSTOMER LOGIN OTP

router.post(
"/request-customer-login-otp",
otpRequestLimiter,
async (req, res) => {
try {
const { phone } = req.body;

  if (!validCustomerLoginPhone(phone)) {
    return res.status(400).json({
      success: false,
      message: "Enter a valid mobile number.",
    });
  }

  if (phone === TEST_PHONE) {
    const key = process.env.TEST_LOGIN_KEY;
    const supplied = req.body.testKey;
    if (!key || key.length < 32 || typeof supplied !== "string" ||
        Buffer.byteLength(key) !== Buffer.byteLength(supplied) ||
        !crypto.timingSafeEqual(Buffer.from(key), Buffer.from(supplied))) {
      return res.status(403).json({ success: false, message: "Invalid test access key." });
    }
  }

  const existingUser = await User.findOne({ phone }).select("+testerInvite");
  if (existingUser?.testerInvite) {
    return await returningTesterOtp(req, res, existingUser, "request");
  }

  if (existingUser && existingUser.role !== "customer") {
    return res.status(403).json({
      success: false,
      message: "This number is not registered as a customer.",
    });
  }

  if (existingUser && !existingUser.isActive) {
    return res.status(403).json({
      success: false,
      message: "Your customer account is inactive.",
    });
  }

  // No SMS transport is wired here. Do not create an unusable OTP or start a cooldown.
  if (phone !== TEST_PHONE && !canDisplayLocalOtp()) {
    return res.status(503).json({
      success: false,
      message: testerEnabled()
        ? "SMS is off for testing. Open your private test link in the browser you used to register."
        : "SMS login is currently unavailable. Please contact support.",
    });
  }

  const existingOTP = await SignupOTP.findOne({ phone });

  if (
    existingOTP &&
    Date.now() - existingOTP.otpLastSentAt.getTime() < 60000
  ) {
    return res.status(429).json({
      success: false,
      message: "Please wait 60 seconds before requesting another OTP.",
    });
  }

  const otp = generateCustomerOTP();

  await SignupOTP.findOneAndUpdate(
    { phone },
    {
      $set: {
        phone,
        purpose: "login",
        otpHash: hashOTP(otp),
        otpExpiresAt: new Date(Date.now() + 5 * 60 * 1000),
        otpAttempts: 0,
        otpLastSentAt: new Date(),
      },
      $unset: {
        name: "",
        email: "",
        passwordHash: "",
      },
    },
    {
      upsert: true,
      returnDocument: "after",
      runValidators: true,
      setDefaultsOnInsert: true,
    }
  );

  if (phone === TEST_PHONE) {
    res.set("Cache-Control", "no-store");
    return res.json({ success: true, message: "Test OTP generated.", devOtp: otp });
  }

  return sendOTPResponse(
    res,
    otp,
    "Use the test OTP below."
  );
} catch (error) {
  console.error("Customer Login OTP Error:", error);

  return res.status(500).json({
    success: false,
    message: "Unable to send login OTP.",
  });
}

}
);

// VERIFY CUSTOMER LOGIN OTP

router.post(
"/verify-customer-login-otp",
otpVerifyLimiter,
async (req, res) => {
try {
const { phone, otp } = req.body;

  if (!validCustomerLoginPhone(phone) || !validCustomerOTP(otp)) {
    return res.status(400).json({
      success: false,
      message: "Invalid phone number or OTP.",
    });
  }

  if (req.body.device) {
    const tester = await User.findOne({ phone }).select("+testerInvite");
    if (tester?.testerInvite) return await returningTesterOtp(req, res, tester, "verify");
  }

  const pending = await SignupOTP.findOne({
    phone,
    purpose: "login",
  });

  if (!pending) {
    return res.status(404).json({
      success: false,
      message: "OTP request not found. Please request a new OTP.",
    });
  }

  if (pending.otpExpiresAt < new Date()) {
    await SignupOTP.deleteOne({ _id: pending._id });

    return res.status(400).json({
      success: false,
      message: "OTP expired. Please request a new OTP.",
    });
  }

  if (pending.otpAttempts >= 5) {
    await SignupOTP.deleteOne({ _id: pending._id });

    return res.status(429).json({
      success: false,
      message: "Too many incorrect attempts. Request a new OTP.",
    });
  }

  if (!compareOTP(otp, pending.otpHash)) {
    await SignupOTP.updateOne({
      _id: pending._id, otpHash: pending.otpHash, otpAttempts: { $lt: 5 }
    }, { $inc: { otpAttempts: 1 } });

    return res.status(400).json({
      success: false,
      message: "Incorrect OTP.",
    });
  }

  const existingUser = await User.findOne({ phone });

  await SignupOTP.deleteOne({ _id: pending._id });

  // EXISTING CUSTOMER
  if (existingUser) {
    if (
      existingUser.role !== "customer" ||
      !existingUser.isActive
    ) {
      return res.status(403).json({
        success: false,
        message: "Customer account is unavailable.",
      });
    }

    return res.json({
      success: true,
      isNewCustomer: false,
      message: "Login successful!",
      token: createToken(existingUser),
      sessionGrant: createSessionGrant(existingUser, JWT_SECRET),
      user: {
        id: existingUser._id,
        name: existingUser.name,
        phone: existingUser.phone,
        email: existingUser.email,
        role: existingUser.role,
      },
    });
  }

  // NEW CUSTOMER
  return res.json({
    success: true,
    isNewCustomer: true,
    message: "Mobile number verified. Please enter your name.",
    verificationToken: createCustomerProfileToken(phone),
  });
} catch (error) {
  console.error("Customer OTP Verification Error:", error);

  return res.status(500).json({
    success: false,
    message: "Unable to verify login OTP.",
  });
}

}
);

// COMPLETE NEW CUSTOMER PROFILE

router.post(
"/complete-customer-profile",
loginLimiter,
async (req, res) => {
try {
const { name, verificationToken } = req.body;

  if (!validName(name)) {
    return res.status(400).json({
      success: false,
      message: "Please enter a valid name.",
    });
  }

  if (!verificationToken) {
    return res.status(400).json({
      success: false,
      message: "Mobile verification is required.",
    });
  }

  let verified;

  try {
    verified = jwt.verify(verificationToken, JWT_SECRET, {
      algorithms: ["HS256"],
    });
  } catch {
    return res.status(401).json({
      success: false,
      message: "Mobile verification expired. Please verify again.",
    });
  }

  if (
    verified.purpose !== "customer-profile-setup" ||
    !validCustomerLoginPhone(verified.phone)
  ) {
    return res.status(401).json({
      success: false,
      message: "Invalid mobile verification.",
    });
  }

  const existingUser = await User.findOne({
    phone: verified.phone,
  });

  if (existingUser) {
    return res.status(409).json({
      success: false,
      message: "This mobile number is already registered.",
    });
  }

  // Customer does not need to know this internal password.
  const randomPassword = crypto.randomBytes(32).toString("hex");

  const passwordHash = await bcrypt.hash(
    randomPassword,
    12
  );

  const newUser = await User.create({
    name: cleanName(name),
    phone: verified.phone,
    password: passwordHash,
    role: "customer",
    isActive: true,
  });

  return res.status(201).json({
    success: true,
    isNewCustomer: true,
    message: "Your ORGANIGO account has been created successfully!",
    token: createToken(newUser),
    sessionGrant: createSessionGrant(newUser, JWT_SECRET),
    user: {
      id: newUser._id,
      name: newUser.name,
      phone: newUser.phone,
      email: newUser.email,
      role: newUser.role,
    },
  });
} catch (error) {
  console.error("Customer Profile Creation Error:", error);

  if (error.code === 11000) {
    return res.status(409).json({
      success: false,
      message: "This mobile number is already registered.",
    });
  }

  return res.status(500).json({
    success: false,
    message: "Unable to create customer account.",
  });
}

}
);

// =====================================
// 7. OLD CUSTOMER PASSWORD LOGIN
// =====================================

router.post(
"/customer-login",
loginLimiter,
async (req, res) => {
try {
const { phone, password } = req.body;

  if (!validPhone(phone) || typeof password !== "string" || !password) {
    return res.status(400).json({
      success: false,
      message: "Valid phone and password are required.",
    });
  }

  const user = await User.findOne({
    phone,
    role: "customer",
  });

  if (!user || !user.isActive) {
    return res.status(401).json({
      success: false,
      message: "Invalid credentials or inactive account.",
    });
  }

  const passwordCorrect = await bcrypt.compare(
    password,
    user.password
  );

  if (!passwordCorrect) {
    return res.status(401).json({
      success: false,
      message: "Incorrect phone number or password.",
    });
  }

  return res.json({
    success: true,
    message: "Customer login successful!",
    token: createToken(user),
    sessionGrant: createSessionGrant(user, JWT_SECRET),
    user: {
      id: user._id,
      name: user.name,
      phone: user.phone,
      email: user.email,
      role: user.role,
    },
  });
} catch (error) {
  console.error("Customer Login Error:", error);

  return res.status(500).json({
    success: false,
    message: "Unable to login.",
  });
}

}
);

// =====================================
// First testing owner only. Render pins the phone and the setup tab's public digest.
// The 256-bit proof stays in that tab. No existing user is promoted or overwritten.
router.post("/setup-testing-owner", loginLimiter, async (req, res) => {
  res.set("Cache-Control", "no-store");
  const {phone, proof, secret, otp, password, name} = req.body || {};
  const binding = process.env.ADMIN_SETUP_BINDING || "";
  const [number, digest, deadline] = binding.split(":");
  if (User.db.name !== "organigo_testing" || !validPhone(phone) || phone !== number ||
      !Number.isSafeInteger(Number(deadline)) || Number(deadline) <= Date.now() ||
      typeof proof !== "string" || !/^[a-f0-9]{64}$/.test(proof) ||
      crypto.createHash("sha256").update(proof).digest("hex") !== digest) {
    return res.status(403).json({message:"This setup tab is not approved or has expired."});
  }
  if (!validName(name) || typeof password !== "string" || password.length < 12 ||
      Buffer.byteLength(password) > 72 || typeof secret !== "string" || !/^[A-Z2-7]{32}$/.test(secret)) {
    return res.status(400).json({message:"Check your name and password (12 characters minimum, 72 bytes maximum)."});
  }
  try {
    const counter = totp.verify(secret, otp);
    if (counter < 0) return res.status(400).json({message:"Enter the current Google Authenticator code."});
    if (await User.exists({$or:[{phone},{role:"superadmin"}]})) {
      return res.status(409).json({message:"Account already exists. Use admin login."});
    }
    const owner = await User.create({
      phone, name: cleanName(name), role:"superadmin", isActive:true,
      password: await bcrypt.hash(password,12),
      adminTotp: totp.seal(secret, phone), adminTotpCounter: counter
    });
    return res.status(201).json({success:true, token:await createAdminLoginToken(owner, req),
      user:{id:owner._id,phone,name:owner.name,role:owner.role}});
  } catch {
    return res.status(409).json({message:"Could not create owner. Check the testing account."});
  }
});

// 8. ADMIN LOGIN - REQUEST OTP
// =====================================

router.post(
"/request-admin-login-otp",
otpRequestLimiter,
async (req, res) => {
try {
const { phone, portal } = req.body;
const portalRole = resolvePortalRole(portal);
if (!portalRole) {
  return res.status(400).json({message:"Invalid login portal."});
}

  if (!validPhone(phone)) {
    return res.status(400).json({
      success: false,
      message: "Enter a valid mobile number.",
    });
  }

  const user = await User.findOne({
    phone,
    role: portalRole,
  }).select("+adminTotp");

  if (!user || !user.isActive || user.role !== portalRole) {
    return res.status(404).json({
      success: false,
      message: "Admin account not found or inactive.",
    });
  }

  if (user.adminTotp) return res.json({
    success: true, authenticator: true, message: "Use your Google Authenticator code."
  });

  return res.status(403).json({
      success: false,
      message: "Google Authenticator setup required."
    });
} catch (error) {
  console.error("Admin Login OTP Error:", error);

  return res.status(500).json({
    success: false,
    message: "Unable to check admin account.",
  });
}

}
);

// =====================================
// 9. ADMIN LOGIN - VERIFY OTP
// =====================================

router.post(
"/verify-admin-login-otp",
otpVerifyLimiter,
async (req, res) => {
try {
const { phone, otp, portal } = req.body;
const portalRole = resolvePortalRole(portal);
if (!portalRole) {
  return res.status(400).json({message:"Invalid login portal."});
}

  if (!validPhone(phone) || !validOTP(otp)) {
    return res.status(400).json({
      success: false,
      message: "Invalid phone number or OTP.",
    });
  }

  const user = await User.findOne({
    phone,
    role: portalRole,
  }).select("+adminTotp");

  if (!user || !user.isActive || user.role !== portalRole) {
    return res.status(404).json({
      success: false,
      message: "Admin account not found.",
    });
  }

  if (user.adminTotp) {
    const counter = totp.verify(totp.open(user.adminTotp, phone), otp);
    const challenge = crypto.randomBytes(24).toString("hex");
    if (counter < 0 || !(await User.updateOne({
      _id:user._id, role:user.role, isActive:true, adminTotp:user.adminTotp,
      $or:[{adminTotpCounter:{$lt:counter}}, {adminTotpCounter:null}]
    }, {$set:{adminTotpCounter:counter, adminChallenge:challenge}})).modifiedCount) {
      await auditAdminLogin(
        req, user,
        "AUTHENTICATOR_FAILED",
        "FAILURE",
        "INVALID_AUTHENTICATOR"
      );

      return res.status(400).json({message:"Use a fresh Authenticator code."});
    }
    return res.json({success:true, verificationToken:jwt.sign({
      userId:user._id, phone, purpose:"admin-login-verified", challenge, portal, role:user.role
    }, JWT_SECRET, {expiresIn:"5m"})});
  }

  return res.status(403).json({
      success: false,
      message: "Google Authenticator setup required."
    });
} catch (error) {
  console.error("Admin OTP Verification Error:", error);

  return res.status(500).json({
    success: false,
    message: "Unable to verify admin OTP.",
  });
}

}
);

// =====================================
// 10. ADMIN / SUPER ADMIN LOGIN
// =====================================

router.post(
"/admin-login",
loginLimiter,
async (req, res) => {
try {
const { phone, password, verificationToken, portal } = req.body;
const portalRole = resolvePortalRole(portal);
if (!portalRole) {
  return res.status(400).json({message:"Invalid login portal."});
}

  if (
    !validPhone(phone) ||
    typeof password !== "string" ||
    !password ||
    !verificationToken
  ) {
    return res.status(400).json({
      success: false,
      message: "Phone, password and OTP verification are required.",
    });
  }

  let verified;

  try {
    verified = jwt.verify(verificationToken, JWT_SECRET, {
      algorithms: ["HS256"],
    });
  } catch {
    return res.status(401).json({
      success: false,
      message: "OTP verification expired. Please verify again.",
    });
  }

  if (
    typeof verified.challenge !== "string" || !/^[a-f0-9]{48}$/.test(verified.challenge) ||
    verified.purpose !== "admin-login-verified" ||
    verified.phone !== phone ||
    verified.portal !== portal ||
    verified.role !== portalRole
  ) {
    return res.status(401).json({
      success: false,
      message: "Invalid OTP verification.",
    });
  }

  const user = await User.findOne({
    _id: verified.userId,
    phone,
    role: portalRole,
  }).select("+adminTotp");

  if (!user || !user.isActive || user.role !== portalRole) {
    return res.status(403).json({
      success: false,
      message: "Admin account unavailable.",
    });
  }

  const passwordCorrect = await bcrypt.compare(
    password,
    user.password
  );

  if (!passwordCorrect) {
    await auditAdminLogin(
      req, user,
      "LOGIN_FAILED",
      "FAILURE",
      "INVALID_CREDENTIALS"
    );
    return res.status(401).json({
      success: false,
      message: "Incorrect password.",
    });
  }

  if (!user.adminTotp || !(await User.updateOne({
    _id: user._id, role: user.role, adminTotp: user.adminTotp,
    adminChallenge: verified.challenge, isActive: true
  }, { $unset: { adminChallenge: 1 } })).modifiedCount) {
    await auditAdminLogin(
      req, user,
      "LOGIN_FAILED",
      "BLOCKED",
      "INVALID_CHALLENGE"
    );

    return res.status(401).json({message:"Please verify again."});
  }

  const token = await createAdminLoginToken(user, req, portal);

  await auditAdminLogin(
    req, user,
    "LOGIN_SUCCESS",
    "SUCCESS"
  );

  return res.json({
    success: true,
    message: "Admin login successful!",
    token,
    user: {
      id: user._id,
      name: user.name,
      phone: user.phone,
      email: user.email,
      role: user.role,
    },
  });
} catch (error) {
  console.error("Admin Login Error:", error);

  return res.status(500).json({
    success: false,
    message: "Unable to login.",
  });
}

}
);

// =====================================
// 11. RIDER LOGIN
// =====================================

router.post(
"/rider-login",
loginLimiter,
async (req, res) => {
try {
const { phone, password } = req.body;

  if (!validPhone(phone) || typeof password !== "string" || !password) {
    return res.status(400).json({
      success: false,
      message: "Valid phone and password are required.",
    });
  }

  const user = await User.findOne({
    phone,
    role: "rider",
  });

  if (!user || !user.isActive) {
    return res.status(401).json({
      success: false,
      message: "Rider account not found or inactive.",
    });
  }

  const passwordCorrect = await bcrypt.compare(
    password,
    user.password
  );

  if (!passwordCorrect) {
    return res.status(401).json({
      success: false,
      message: "Invalid credentials.",
    });
  }

  return res.json({
    success: true,
    message: "Rider login successful!",
    token: createToken(user),
    user: {
      id: user._id,
      name: user.name,
      phone: user.phone,
      role: user.role,
    },
  });
} catch (error) {
  console.error("Rider Login Error:", error);

  return res.status(500).json({
    success: false,
    message: "Unable to login.",
  });
}

}
);

// =====================================
// 12. CUSTOMER - REQUEST RESET OTP
// =====================================

router.post(
"/request-reset-otp",
otpRequestLimiter,
async (req, res) => {
try {
const { phone } = req.body;

  if (!validPhone(phone)) {
    return res.status(400).json({
      success: false,
      message: "Enter a valid mobile number.",
    });
  }

  const user = await User.findOne({
    phone,
    role: "customer",
  });

  if (!user || !user.isActive) {
    return res.status(404).json({
      success: false,
      message: "Customer account not found.",
    });
  }

  if (
    user.otpLastSentAt &&
    Date.now() - user.otpLastSentAt.getTime() < 60000
  ) {
    return res.status(429).json({
      success: false,
      message: "Please wait 60 seconds before requesting another OTP.",
    });
  }

  const otp = generateOTP();

  user.otpHash = hashOTP(otp);
  user.otpExpiresAt = new Date(Date.now() + 5 * 60 * 1000);
  user.otpPurpose = "reset-password";
  user.otpAttempts = 0;
  user.otpLastSentAt = new Date();

  await user.save();

  return sendOTPResponse(
    res,
    otp,
    "Customer password reset OTP generated."
  );
} catch (error) {
  console.error("Customer Reset OTP Error:", error);

  return res.status(500).json({
    success: false,
    message: "Unable to generate reset OTP.",
  });
}

}
);

// =====================================
// 13. ADMIN - REQUEST RESET OTP
// =====================================

router.post(
"/request-admin-reset-otp",
otpRequestLimiter,
async (req, res) => {
try {
return res.status(403).json({
      success: false,
      message: "Contact your authorized administrator for secure password recovery."
    });
} catch (error) {
  console.error("Admin Reset OTP Error:", error);

  return res.status(500).json({
    success: false,
    message: "Unable to generate admin reset OTP.",
  });
}

}
);

// =====================================
// 14. COMMON PASSWORD RESET
// =====================================

const resetPassword = async (req, res, allowedRoles) => {
try {
const {
phone,
otp,
newPassword,
confirmPassword,
} = req.body;

if (!validPhone(phone) || !validOTP(otp)) {
  return res.status(400).json({
    success: false,
    message: "Invalid phone number or OTP.",
  });
}

if (
  typeof newPassword !== "string" ||
  newPassword.length < 6
) {
  return res.status(400).json({
    success: false,
    message: "Password must contain at least 6 characters.",
  });
}

if (newPassword !== confirmPassword) {
  return res.status(400).json({
    success: false,
    message: "Passwords do not match.",
  });
}

const user = await User.findOne({
  phone,
  role: { $in: allowedRoles },
});

if (!user || !user.isActive) {
  return res.status(404).json({
    success: false,
    message: "Account not found.",
  });
}

if (
  user.otpPurpose !== "reset-password" ||
  !user.otpHash ||
  !user.otpExpiresAt ||
  user.otpExpiresAt < new Date()
) {
  return res.status(400).json({
    success: false,
    message: "OTP expired. Request a new OTP.",
  });
}

if (user.otpAttempts >= 5) {
  return res.status(429).json({
    success: false,
    message: "Too many incorrect attempts. Request a new OTP.",
  });
}

if (!compareOTP(otp, user.otpHash)) {
  user.otpAttempts += 1;
  await user.save();

  return res.status(400).json({
    success: false,
    message: "Incorrect OTP.",
  });
}

user.password = await bcrypt.hash(newPassword, 12);
user.passwordChangedAt = new Date();

clearOTP(user);

await user.save();

return res.json({
  success: true,
  message: "Password reset successfully. Please login.",
});

} catch (error) {
console.error("Password Reset Error:", error);

return res.status(500).json({
  success: false,
  message: "Unable to reset password.",
});

}
};

// =====================================
// 15. CUSTOMER PASSWORD RESET
// =====================================

router.post(
"/reset-password",
passwordResetLimiter,
(req, res) => {
return resetPassword(req, res, ["customer"]);
}
);

// =====================================
// 16. ADMIN PASSWORD RESET
// =====================================

router.post(
"/admin-reset-password",
passwordResetLimiter,
(req, res) => {
return res.status(403).json({
  success: false,
  message: "Admin OTP password reset is disabled."
});
}
);

// =====================================
// EXPORT ROUTER
// =====================================


/* =====================================
   SUPER ADMIN SESSION MANAGEMENT
===================================== */

const {
  protect: protectAdminSession,
  authorize: authorizeAdminSession
} = require("../middleware/auth");

const {
  revokeAdminSession,
  revokeAllAdminSessions
} = require("../utils/adminSessionService");

router.get(
  "/admin-session",
  protectAdminSession,
  authorizeAdminSession("superadmin", "admin"),
  (req, res) => {
    res.set("Cache-Control", "no-store");
    return res.json({
      success: true,
      active: true
    });
  }
);


// ADMIN_SESSION_AUDIT_V1

async function auditSessionAction(
  req,
  event,
  severity = "INFO",
  targetId = null
) {
  await recordSecurityEvent({
    actorId: req.user.userId,
    actorRole: "superadmin",
    event,
    outcome: "SUCCESS",
    severity,
    reasonCode: "USER_REQUEST",
    targetId
  }, req);
}

router.post(
  "/admin-session/logout",
  protectAdminSession,
  authorizeAdminSession("superadmin", "admin"),
  async (req, res) => {
    try {
      const revoked = await revokeAdminSession(
        req.user.userId,
        req.user.sessionId
      );

      if (revoked && req.user.role === "superadmin") {
        await auditSessionAction(req, "LOGOUT");
      }

      return res.json({
        success: true,
        message: "Logged out securely."
      });
    } catch {
      return res.status(503).json({
        success: false,
        message: "Unable to revoke session. Please retry."
      });
    }
  }
);

router.post(
  "/admin-session/logout-all",
  protectAdminSession,
  authorizeAdminSession("superadmin"),
  async (req, res) => {
    try {
      const revoked = await revokeAllAdminSessions(
        req.user.userId
      );

      if (revoked > 0) {
        await auditSessionAction(
          req,
          "LOGOUT_ALL",
          "CRITICAL"
        );
      }

      return res.json({
        success: true,
        revoked,
        message: "All sessions revoked."
      });
    } catch {
      return res.status(503).json({
        success: false,
        message: "Unable to revoke sessions. Please retry."
      });
    }
  }
);


// SUPERADMIN_DEVICE_MANAGEMENT_V1

const DeviceSession = require("../models/AdminSession");

const {
  IDLE_TIMEOUT_MS: DEVICE_IDLE_TIMEOUT_MS
} = require("../utils/adminSessionPolicy");

// List active sessions belonging to the current owner.
router.get(
  "/admin-sessions",
  protectAdminSession,
  authorizeAdminSession("superadmin"),
  async (req, res) => {
    res.set("Cache-Control", "no-store");

    try {
      const sessions = await DeviceSession.find({
        userId: req.user.userId,
        revokedAt: null,
        $expr: {
          $and: [
            { $gt: ["$expiresAt", "$$NOW"] },
            { $lte: ["$lastActivityAt", "$$NOW"] },
            {
              $gt: [
                "$lastActivityAt",
                {
                  $subtract: [
                    "$$NOW",
                    DEVICE_IDLE_TIMEOUT_MS
                  ]
                }
              ]
            }
          ]
        }
      })
        .select(
          "_id sessionId userAgent ipAddress createdAt lastActivityAt expiresAt"
        )
        .sort({ lastActivityAt: -1 })
        .limit(100)
        .lean();

      return res.json({
        success: true,
        sessions: sessions.map(session => ({
          id: String(session._id),
          current: session.sessionId === req.user.sessionId,
          userAgent: session.userAgent,
          ipAddress: session.ipAddress,
          loginAt: session.createdAt,
          lastActivityAt: session.lastActivityAt,
          expiresAt: session.expiresAt
        }))
      });
    } catch {
      return res.status(503).json({
        success: false,
        message: "Unable to load active sessions."
      });
    }
  }
);

// Revoke another session owned by the current Super Admin.
router.delete(
  "/admin-sessions/:id",
  protectAdminSession,
  authorizeAdminSession("superadmin"),
  async (req, res) => {
    res.set("Cache-Control", "no-store");

    const id = req.params.id;

    if (!/^[a-fA-F0-9]{24}$/.test(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid device identifier."
      });
    }

    try {
      const result = await DeviceSession.updateOne({
        _id: id,
        userId: req.user.userId,
        sessionId: { $ne: req.user.sessionId },
        revokedAt: null
      }, {
        $set: { revokedAt: new Date() }
      });

      if (result.modifiedCount !== 1) {
        return res.status(404).json({
          success: false,
          message: "Device unavailable. Use Logout for your current session."
        });
      }

      await auditSessionAction(
        req,
        "DEVICE_REVOKED",
        "WARNING",
        id
      );

      return res.json({
        success: true,
        message: "Device session revoked."
      });
    } catch {
      return res.status(503).json({
        success: false,
        message: "Unable to revoke device session."
      });
    }
  }
);


// SUPERADMIN_AUDIT_HISTORY_V1

const AuditHistory = require("../models/SecurityAudit");

router.get(
  "/security-audit",
  protectAdminSession,
  authorizeAdminSession("superadmin"),
  async (req, res) => {
    res.set("Cache-Control", "no-store");

    try {
      const {
        event,
        severity,
        outcome,
        from,
        to,
        page = "1",
        limit = "25"
      } = req.query;

      const invalid = () => res.status(400).json({
        success: false,
        message: "Invalid audit history filters."
      });

      if (
        typeof page !== "string" ||
        typeof limit !== "string" ||
        !/^[0-9]+$/.test(page) ||
        !/^[0-9]+$/.test(limit)
      ) return invalid();

      const pageNumber = Number(page);
      const pageSize = Number(limit);

      if (
        !Number.isSafeInteger(pageNumber) ||
        !Number.isSafeInteger(pageSize) ||
        pageNumber < 1 ||
        pageNumber > 1000 ||
        pageSize < 1 ||
        pageSize > 100
      ) return invalid();

      // Never accept an account ID from the browser.
      const filter = {
        actorId: req.user.userId,
        actorRole: "superadmin"
      };

      for (const [key, value] of [
        ["event", event],
        ["severity", severity],
        ["outcome", outcome]
      ]) {
        if (value === undefined) continue;

        const allowed =
          AuditHistory.schema.path(key).enumValues;

        if (
          typeof value !== "string" ||
          !allowed.includes(value)
        ) return invalid();

        filter[key] = value;
      }

      function parseDate(value) {
        if (
          typeof value !== "string" ||
          !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value)
        ) return null;

        const date = new Date(value + "T00:00:00.000Z");

        if (
          !Number.isFinite(date.getTime()) ||
          date.toISOString().slice(0, 10) !== value
        ) return null;

        return date;
      }

      if (from !== undefined || to !== undefined) {
        filter.createdAt = {};

        if (from !== undefined) {
          const start = parseDate(from);
          if (!start) return invalid();

          filter.createdAt.$gte = start;
        }

        if (to !== undefined) {
          const end = parseDate(to);
          if (!end) return invalid();

          end.setUTCDate(end.getUTCDate() + 1);
          filter.createdAt.$lt = end;
        }

        if (
          filter.createdAt.$gte &&
          filter.createdAt.$lt &&
          filter.createdAt.$gte >= filter.createdAt.$lt
        ) return invalid();
      }

      const [entries, total] = await Promise.all([
        AuditHistory.find(filter)
          .select(
            "_id event outcome severity reasonCode ipAddress userAgent createdAt"
          )
          .sort({ createdAt: -1, _id: -1 })
          .skip((pageNumber - 1) * pageSize)
          .limit(pageSize)
          .maxTimeMS(5000)
          .lean(),

        AuditHistory.countDocuments(filter)
          .maxTimeMS(5000)
      ]);

      return res.json({
        success: true,

        entries: entries.map(entry => ({
          id: String(entry._id),
          event: entry.event,
          outcome: entry.outcome,
          severity: entry.severity,
          reasonCode: entry.reasonCode,
          ipAddress: entry.ipAddress,
          userAgent: entry.userAgent,
          createdAt: entry.createdAt
        })),

        pagination: {
          page: pageNumber,
          limit: pageSize,
          total,
          totalPages: Math.ceil(total / pageSize)
        }
      });

    } catch {
      return res.status(503).json({
        success: false,
        message: "Unable to load security history."
      });
    }
  }
);

module.exports = router;
