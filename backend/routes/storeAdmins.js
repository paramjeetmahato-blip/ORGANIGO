const totp = require("../config/adminTotp");
const router = require("express").Router();
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const User = require("../models/User");
const Branch = require("../models/Branch");
const Organization = require("../models/Organization");
const Member = require("../models/OrganizationMember");

const { protect, authorize } = require("../middleware/auth");
const {
  ROLE_PERMISSIONS,
  ALL_PERMISSIONS,
  getDefaultPermissions,
  getEffectivePermissions
} = require("../config/organizationPermissions");

const {
  DEFAULT_MANAGEMENT_MODE,
  isValidManagementMode
} = require("../config/storeManagement");

router.use(protect, authorize("superadmin"));

const validId = value =>
  typeof value === "string" && /^[a-f0-9]{24}$/i.test(value);

function fail(message, status = 400) {
  throw Object.assign(new Error(message), { status });
}

const EMPLOYEE_ROLES = Object.freeze(
  Object.keys(ROLE_PERMISSIONS).filter(
    role => !["OWNER", "DELIVERY_RIDER"].includes(role)
  )
);

function employeeAccess(body = {}) {
  const role = body.role ?? "STORE_MANAGER";
  const permissionMode =
    body.permissionMode ?? (role === "CUSTOM" ? "CUSTOM" : "DEFAULT");

  if (!EMPLOYEE_ROLES.includes(role)) {
    fail("Select a valid employee role.");
  }

  if (!["DEFAULT", "CUSTOM"].includes(permissionMode)) {
    fail("Invalid permission mode.");
  }

  if (role === "CUSTOM" && permissionMode !== "CUSTOM") {
    fail("Custom role requires custom permissions.");
  }

  const selected = body.permissions ?? [];

  if (!Array.isArray(selected) ||
      selected.some(p => !ALL_PERMISSIONS.includes(p))) {
    fail("Invalid employee permissions.");
  }

  if (selected.includes("MANAGE_ORGANIZATION")) {
    fail("Organization owner permission cannot be assigned.");
  }

  if (
    role === "PACKING_STAFF" &&
    selected.some(
      permission =>
        !getDefaultPermissions("PACKING_STAFF")
          .includes(permission)
    )
  ) {
    fail("Packing Staff can only receive packing permissions.");
  }

  const permissions = [...new Set(selected)];

  if (permissionMode === "CUSTOM" && !permissions.length) {
    fail("Select at least one permission.");
  }

  return {
    role,
    permissionMode,
    permissions: permissionMode === "CUSTOM"
      ? permissions
      : [...new Set([
          ...getDefaultPermissions(role),
          ...permissions
        ])]
  };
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
        ? "That account, membership or store code already exists."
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

// STORE_OVERVIEW_V1

const {
  getStoreOverview
} = require("../utils/storeOverviewService");

// STORE_DETAILS_V1

const {
  getStoreDetails
} = require("../utils/storeDetailsService");

router.get("/stores/:id", async (req, res) => {
  res.set("Cache-Control", "no-store");

  try {
    const result = await getStoreDetails(req.params.id);

    if (!result.success) {
      return res.status(result.status).json({
        success: false,
        message: result.message
      });
    }

    return res.status(200).json({
      success: true,
      store: result.store
    });

  } catch {
    console.error("Store details request failed.");

    return res.status(503).json({
      success: false,
      message: "Unable to load store details."
    });
  }
});

// STORE_PROFILE_UPDATE_V1

const {
  updateStoreProfile
} = require("../utils/storeProfileService");

const {
  recordSecurityEvent
} = require("../utils/securityAuditService");

router.patch("/stores/:id/profile", async (req, res) => {
  res.set("Cache-Control", "no-store");

  try {
    const result = await updateStoreProfile(
      req.params.id,
      req.body
    );

    if (!result.success) {
      return res.status(result.status).json({
        success: false,
        message: result.message
      });
    }

    const auditRecorded = await recordSecurityEvent({
      actorId: req.user.userId,
      actorRole: "superadmin",
      event: "STORE_PROFILE_UPDATED",
      outcome: "SUCCESS",
      severity: "INFO",
      reasonCode: "SETTINGS_UPDATED",
      targetId: result.store._id
    }, req);

    return res.status(200).json({
      success: true,
      message: "Store profile updated successfully.",
      store: result.store,
      auditRecorded
    });

  } catch {
    console.error("Store profile update failed.");

    return res.status(503).json({
      success: false,
      message: "Update could not be confirmed. Refresh before retrying."
    });
  }
});

router.get("/overview", async (req, res) => {
  res.set("Cache-Control", "no-store");

  try {
    const result = await getStoreOverview(req.query);

    if (!result.success) {
      return res.status(result.status).json({
        success: false,
        message: result.message
      });
    }

    return res.status(200).json({
      success: true,
      stores: result.stores,
      statistics: result.statistics,
      pagination: result.pagination
    });

  } catch {
    console.error("Store overview request failed.");

    return res.status(503).json({
      success: false,
      message: "Unable to load store overview. Please try again."
    });
  }
});

router.get("/options", run(async () => {
  const organizations = await Organization.find({
    approvalStatus: "APPROVED",
    isActive: true
  }).select("businessName organizationCode");

  const stores = await Branch.find({
    organizationId: { $in: organizations.map(x => x._id) },
    isActive: true
  }).select("branchName branchCode organizationId branchType address.city marketplaceEnabled location deliveryRadiusKm managementMode");

  const admins = await User.find({
    role: "admin",
    isActive: true
  }).select("name phone role");

  return {
    organizations,
    stores,
    admins,
    employeeRoles: EMPLOYEE_ROLES.map(role => ({
      value: role,
      label: role.toLowerCase().split("_").map(
        word => word.charAt(0).toUpperCase() + word.slice(1)
      ).join(" "),
      defaultPermissions: getDefaultPermissions(role)
    })),
    availablePermissions: ALL_PERMISSIONS.filter(
      permission => permission !== "MANAGE_ORGANIZATION"
    )
  };
}));

router.get("/", run(async () => {
  const memberships = await Member.find({
    role: { $in: EMPLOYEE_ROLES },
    accessScope: "SELECTED_BRANCHES"
  })
    .populate("userId", "name phone email role isActive")
    .populate("organizationId", "businessName")
    .populate("branchIds", "branchName branchCode")
    .sort({ createdAt: -1 });

  return { memberships };
}));

router.post("/partner", run(async req => {
  if(req.body?.franchiseId && !validId(req.body.franchiseId)) fail("Invalid managing branch.");
  const managementMode =
    req.body?.managementMode ?? DEFAULT_MANAGEMENT_MODE;

  if (!isValidManagementMode(managementMode)) {
    fail("Select a valid store management mode.");
  }

  const { organizationId, branchName, branchCode, phone, city, addressLine, pincode, state } = req.body || {};
  const text = (value, max) => typeof value === "string" && value.trim().length >= 2 && value.length <= max;
  if (!text(branchName, 90) || !text(branchCode, 30) || !/^[A-Z0-9_-]+$/i.test(branchCode) ||
      !text(phone, 10) || !/^[6-9][0-9]{9}$/.test(phone) || !text(city, 80) ||
      !text(addressLine, 180) || !text(state, 60) || !text(pincode, 6) || !/^[1-9][0-9]{5}$/.test(pincode))
    fail("Check the partner name, code, mobile and address.");
  const code = branchCode.toUpperCase();
  const branchType = ["OWN","FRANCHISE"].includes(req.body.branchType) ? req.body.branchType : "PARTNER";
  const terms={};
  if(branchType==="PARTNER"){
    const legacy=!req.body.profile&&req.body.commission===undefined&&req.body.vendorCategory===undefined;
    const {vendorCategory,commission}=legacy?{vendorCategory:"OTHER",commission:"0"}:req.body;
    if(!Branch.schema.path("vendorCategory").enumValues.includes(vendorCategory) ||
      typeof commission!=="string" || !/^\d{1,3}(?:\.\d{1,2})?$/.test(commission) || Number(commission)>100)
      fail("Select a vendor type and enter a commission between 0 and 100%.");
    Object.assign(terms,{vendorCategory,commissionBps:legacy?undefined:Math.round(Number(commission)*100),
      termsRevision:1,termsBy:req.user.userId,termsAt:new Date()});
  }
  const address = { addressLine: addressLine.trim(), city: city.trim(), state: state.trim(), pincode };
  return mongoose.connection.transaction(async session => {
    let organization;
    if (organizationId === "new") {
      const [created] = await Organization.create([{
        organizationCode: branchType + "-" + code, businessName: branchName.trim(),
        approvalStatus: "APPROVED", phone, address, onlineStoreEnabled: false,
        ...(terms.vendorCategory && {businessType:["HOTEL","CAFE","DHABA"].includes(terms.vendorCategory)?"RESTAURANT":terms.vendorCategory==="GENERAL"?"OTHER":terms.vendorCategory})
      }], { session });
      organization = created;
    } else {
      if (!validId(organizationId)) fail("Select an organization.");
      organization = await Organization.findOne({
        _id: organizationId, isActive: true, approvalStatus: "APPROVED"
      }).session(session);
      if (!organization) fail("Choose an active approved organization.");
    }
    const [branch] = await Branch.create([{
      organizationId: organization._id, branchName: branchName.trim(), branchCode: code,
      branchType, phone, address, managementMode, isDefault: false, ...terms, ...(branchType==="PARTNER"&&req.body.franchiseId?{franchiseId:req.body.franchiseId}:{})
    }], { session });
    if(branchType==="PARTNER"){
      await require("../services/vendorProfile").creation(branch,req.body,req.user.userId,session);
      await require("../services/franchiseVendors").assign(req.body,address,branch._id,req.user.userId,session);
    }
    return { branchId: branch._id, message: branchType==="PARTNER"?"Vendor draft saved. Complete verification before activation.":"Store added. Choose an administrator below." };
  });
}));

router.patch("/:id/management-mode", run(async req => {
  const { managementMode } = req.body || {};

  if (!isValidManagementMode(managementMode)) {
    fail("Select a valid store management mode.");
  }

  if (!/^[a-f0-9]{24}$/i.test(req.params.id)) {
    fail("Invalid store ID.");
  }

  const store = await Branch.findOneAndUpdate(
    { _id: req.params.id, isActive: true },
    { $set: { managementMode } },
    { returnDocument: "after", runValidators: true }
  ).select("_id managementMode");

  if (!store) {
    fail("Active store not found.");
  }

  return {
    success: true,
    message: "Store management mode updated.",
    managementMode: store.managementMode
  };
}));

router.patch("/:id/delivery", run(async req => {
  const {enabled,latitude,longitude,radius} = req.body || {};
  if (typeof enabled !== "boolean") fail("Choose a listing status.");
  if (enabled && (!Number.isFinite(latitude) || Math.abs(latitude)>90 ||
      !Number.isFinite(longitude) || Math.abs(longitude)>180 ||
      !Number.isFinite(radius) || radius<=0 || radius>100)) fail("Check the store pin and delivery radius.");
  return mongoose.connection.transaction(async session => {
    const branch = await activeStore(req.params.id, session);
    if (enabled) {
      const managers = await Member.find({organizationId:branch.organizationId,role:"STORE_MANAGER",
        status:"ACTIVE",branchIds:branch._id}).select("userId").session(session);
      if (!await User.exists({_id:{$in:managers.map(m=>m.userId)},role:"admin",isActive:true,
        adminTotp:{$type:"string",$ne:""}}).session(session)) fail("Assign an active store admin with Authenticator first.");
      if (!branch.address?.city) fail("Set a store city before publishing.");
      branch.location = {latitude,longitude};
      branch.deliveryRadiusKm = radius;
      await Organization.updateOne({_id:branch.organizationId},{$set:{onlineStoreEnabled:true}},{session});
    }
    branch.marketplaceEnabled = enabled;
    await branch.save({session});
    return {message:enabled ? "Delivery zone enabled. Only priced items with stock can appear." : "Store removed from marketplace delivery."};
  });
}));

router.post("/", run(async req => {
  const { name, phone, password, branchId } = req.body;
  const access = employeeAccess(req.body);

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

  const { secret, otp } = req.body;
  if (typeof secret !== "string" || !/^[A-Z2-7]{32}$/.test(secret) ||
      typeof otp !== "string" || !/^[0-9]{6}$/.test(otp)) fail("Complete Google Authenticator setup.");
  const counter = totp.verify(secret, otp);
  if (counter < 0) fail("Enter the current Google Authenticator code.");
  const hash = await bcrypt.hash(password, 12);

  return mongoose.connection.transaction(async session => {
    const branch = await activeStore(branchId, session);
    if (branch.branchType === "PARTNER" && branch.vendorStatus && !["Approved","Active"].includes(branch.vendorStatus)
        && await Branch.exists({_id:branch._id,vendorPrivate:{$exists:true}}).session(session)) {
      fail("Approve this vendor before assigning an account.",403);
    }

    if (await User.exists({ phone }).session(session)) {
      fail("Mobile number already registered.", 409);
    }

    const [user] = await User.create([{
      name: name.trim(),
      phone,
      password: hash,
      adminTotp: totp.seal(secret, phone), adminTotpCounter: counter,
      role: "admin",
      isActive: true
    }], { session });

    const [membership] = await Member.create([{
      userId: user._id,
      organizationId: branch.organizationId,
      role: access.role,
      permissionMode: access.permissionMode,
      accessScope: "SELECTED_BRANCHES",
      branchIds: [branch._id],
      permissions: access.permissions,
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
  const access = employeeAccess(req.body);

  if (!validId(userId)) fail("Invalid admin.");

  return mongoose.connection.transaction(async session => {
    const branch = await activeStore(branchId, session);
    if (branch.branchType === "PARTNER" && branch.vendorStatus && !["Approved","Active"].includes(branch.vendorStatus)
        && await Branch.exists({_id:branch._id,vendorPrivate:{$exists:true}}).session(session)) {
      fail("Approve this vendor before assigning an account.",403);
    }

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
      const requestedRoleChange =
        req.body.role !== undefined ||
        req.body.permissionMode !== undefined ||
        req.body.permissions !== undefined;

      if (requestedRoleChange) {
        fail("This admin already has an organization membership. Edit its permissions separately.", 409);
      }

      if (!EMPLOYEE_ROLES.includes(existing.role) || existing.status !== "ACTIVE" ||
          existing.accessScope !== "SELECTED_BRANCHES")
        fail("Review the existing organization membership before assigning this store.", 409);
      if (existing.branchIds.some(id => String(id) === branchId))
        fail("This admin already manages the selected store.", 409);
      await Member.updateOne({ _id: existing._id },
        { $addToSet: { branchIds: branch._id } }, { session });
      return { message: "Store added to this admin’s existing access.", membershipId: existing._id };
    }

    const [membership] = await Member.create([{
      userId,
      organizationId: branch.organizationId,
      role: access.role,
      permissionMode: access.permissionMode,
      accessScope: "SELECTED_BRANCHES",
      branchIds: [branch._id],
      permissions: access.permissions,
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
      role: { $in: EMPLOYEE_ROLES },
      accessScope: "SELECTED_BRANCHES"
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


// =====================================
// UPDATE EMPLOYEE ROLE AND PERMISSIONS
// =====================================

router.patch("/:id/permissions", run(async req => {
  if (!validId(req.params.id)) {
    fail("Invalid employee membership.");
  }

  const body = req.body || {};

  if (
    typeof body.role !== "string" ||
    typeof body.permissionMode !== "string" ||
    !Array.isArray(body.permissions)
  ) {
    fail("Provide role, permission mode and permissions.");
  }

  const access = employeeAccess(body);

  return mongoose.connection.transaction(async session => {
    const membership = await Member.findOne({
      _id: req.params.id,
      role: { $in: EMPLOYEE_ROLES },
      accessScope: "SELECTED_BRANCHES"
    }).session(session);

    if (!membership) {
      fail("Employee membership not found.", 404);
    }

    const user = await User.exists({
      _id: membership.userId,
      role: "admin"
    }).session(session);

    if (!user) {
      fail("Employee account not found.", 404);
    }

    membership.role = access.role;
    membership.permissionMode = access.permissionMode;
    membership.permissions = access.permissions;

    await membership.save({ session });

    await recordSecurityEvent({
      actorId: req.user.userId,
      actorRole: "superadmin",
      event: "PERMISSION_CHANGED",
      outcome: "SUCCESS",
      reasonCode: "PERMISSIONS_UPDATED",
      targetId: membership._id
    }, req, session);

    return {
      message: "Employee permissions updated successfully.",
      membershipId: membership._id,
      role: membership.role,
      permissionMode: membership.permissionMode,
      permissions: membership.permissions,
      effectivePermissions: getEffectivePermissions(membership)
    };
  });
}));

module.exports = router;
