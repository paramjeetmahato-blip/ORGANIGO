const router = require("express").Router();
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const User = require("../models/User");
const Branch = require("../models/Branch");
const Organization = require("../models/Organization");
const Member = require("../models/OrganizationMember");

const { protect, authorize } = require("../middleware/auth");
const {
  getDefaultPermissions
} = require("../config/organizationPermissions");

router.use(protect, authorize("superadmin"));

const validId = value =>
  typeof value === "string" && /^[a-f0-9]{24}$/i.test(value);

function fail(message, status = 400) {
  throw Object.assign(new Error(message), { status });
}

const run = handler => async (req, res) => {
  try {
    res.json({ success: true, ...await handler(req) });
  } catch (error) {
    const status = error.code === 11000
      ? 409
      : error.status || 500;

    res.status(status).json({
      success: false,
      message: error.code === 11000
        ? "Account or membership already exists."
        : error.status
          ? error.message
          : "Unable to complete request."
    });
  }
};

async function activeStore(branchId, session) {
  if (!validId(branchId)) fail("Invalid store.");

  const branch = await Branch.findOne({
    _id: branchId,
    isActive: true
  }).session(session);

  if (!branch) fail("Active store not found.", 404);

  const organization = await Organization.exists({
    _id: branch.organizationId,
    approvalStatus: "APPROVED",
    isActive: true
  }).session(session);

  if (!organization) fail("Organization is not active.");

  return branch;
}

router.get("/options", run(async () => {
  const organizations = await Organization.find({
    approvalStatus: "APPROVED",
    isActive: true
  }).select("businessName organizationCode");

  const stores = await Branch.find({
    organizationId: { $in: organizations.map(x => x._id) },
    isActive: true
  }).select("branchName branchCode organizationId");

  const admins = await User.find({
    role: "admin",
    isActive: true
  }).select("name phone role");

  return { organizations, stores, admins };
}));

router.get("/", run(async () => {
  const memberships = await Member.find({
    role: "STORE_MANAGER"
  })
    .populate("userId", "name phone email role isActive")
    .populate("organizationId", "businessName")
    .populate("branchIds", "branchName branchCode")
    .sort({ createdAt: -1 });

  return { memberships };
}));

router.post("/", run(async req => {
  const { name, phone, password, branchId } = req.body;

  if (typeof name !== "string" ||
      name.trim().length < 3 ||
      name.trim().length > 100) {
    fail("Enter a valid name.");
  }

  if (typeof phone !== "string" ||
      !/^[6-9]\d{9}$/.test(phone)) {
    fail("Enter a valid mobile number.");
  }

  if (typeof password !== "string" ||
      password.length < 12 ||
      Buffer.byteLength(password) > 72) {
    fail("Password must contain at least 12 characters and at most 72 bytes.");
  }

  const hash = await bcrypt.hash(password, 12);

  return mongoose.connection.transaction(async session => {
    const branch = await activeStore(branchId, session);

    if (await User.exists({ phone }).session(session)) {
      fail("Mobile number already registered.", 409);
    }

    const [user] = await User.create([{
      name: name.trim(),
      phone,
      password: hash,
      role: "admin",
      isActive: true
    }], { session });

    const [membership] = await Member.create([{
      userId: user._id,
      organizationId: branch.organizationId,
      role: "STORE_MANAGER",
      accessScope: "SELECTED_BRANCHES",
      branchIds: [branch._id],
      permissions: getDefaultPermissions("STORE_MANAGER"),
      status: "ACTIVE",
      invitedBy: req.user.userId
    }], { session });

    return {
      message: "Store Admin created successfully.",
      userId: user._id,
      membershipId: membership._id
    };
  });
}));

router.post("/assign", run(async req => {
  const { userId, branchId } = req.body;

  if (!validId(userId)) fail("Invalid admin.");

  return mongoose.connection.transaction(async session => {
    const branch = await activeStore(branchId, session);

    const user = await User.findOne({
      _id: userId,
      role: "admin",
      isActive: true
    }).session(session);

    if (!user) fail("Active admin not found.", 404);

    const existing = await Member.findOne({
      userId,
      organizationId: branch.organizationId
    }).session(session);

    if (existing) {
      fail("Admin already has an organization membership. Review it before reassignment.", 409);
    }

    const [membership] = await Member.create([{
      userId,
      organizationId: branch.organizationId,
      role: "STORE_MANAGER",
      accessScope: "SELECTED_BRANCHES",
      branchIds: [branch._id],
      permissions: getDefaultPermissions("STORE_MANAGER"),
      status: "ACTIVE",
      invitedBy: req.user.userId
    }], { session });

    return {
      message: "Existing Admin assigned successfully.",
      membershipId: membership._id
    };
  });
}));

router.patch("/:id/status", run(async req => {
  const { status } = req.body;

  if (!validId(req.params.id) ||
      !["ACTIVE", "SUSPENDED"].includes(status)) {
    fail("Invalid membership or status.");
  }

  return mongoose.connection.transaction(async session => {
    const membership = await Member.findOne({
      _id: req.params.id,
      role: "STORE_MANAGER"
    }).session(session);

    if (!membership) fail("Membership not found.", 404);

    if (status === "ACTIVE") {
      const user = await User.exists({
        _id: membership.userId,
        role: "admin",
        isActive: true
      }).session(session);

      if (!user) fail("Admin account is inactive.");

      if (!membership.branchIds.length) fail("No assigned store.");

      for (const id of membership.branchIds) {
        const branch = await activeStore(String(id), session);

        if (String(branch.organizationId) !==
            String(membership.organizationId)) {
          fail("Invalid store assignment.");
        }
      }
    }

    membership.status = status;
    await membership.save({ session });

    return { message: "Membership status updated." };
  });
}));

module.exports = router;
