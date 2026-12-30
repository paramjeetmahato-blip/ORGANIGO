const testerSessionValid = require("./testerSessionValid");
const jwt = require("jsonwebtoken");
const { matchesPortal } = require("../utils/adminPortalPolicy");
const { validCustomerSession } = require("../utils/customerSessionService");
const User = require("../models/User");
const { validateAdminSession } = require("../utils/adminSessionService");

// =================================
// VERIFY LOGIN TOKEN + DATABASE USER
// =================================

const protect = async (req, res, next) => {
  let customerToken = false;
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Please login first.",
      });
    }

    const token = authHeader.split(" ")[1];

    const decoded = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ["HS256"],
    });

    customerToken = decoded.role === "customer" && !decoded.purpose;

    // Get latest user from MongoDB
    const user = await User.findById(decoded.userId).select(
      "_id name phone email role isActive passwordChangedAt staffAccessMode +testerInvite"
    );

    if (!user || !user.isActive || decoded.purpose || decoded.role !== user.role) {
      return res.status(401).json({
        success: false,
        message: "Account inactive or unavailable.",
      });
    }

    if (!await testerSessionValid(user)) {
      return res.status(401).json({ message: "Testing access ended." });
    }

    if (["superadmin", "admin"].includes(user.role)) {
      if (!matchesPortal(decoded.portal, user.role)) {
        return res.status(401).json({
          success: false,
          message: "Invalid admin portal. Please login again."
        });
      }
      // SUPERADMIN_PASSWORD_INVALIDATION
      const passwordVersion = user.passwordChangedAt
        ? new Date(user.passwordChangedAt).getTime()
        : 0;

      if (
        !Number.isFinite(passwordVersion) ||
        decoded.pwdVersion !== passwordVersion
      ) {
        return res.status(401).json({
          success: false,
          message: "Password changed. Please login again."
        });
      }

      const validSession = await validateAdminSession(
        user._id,
        decoded.sid,
        user.role,
        decoded.portal
      );

      if (!validSession) {
        return res.status(401).json({
          success: false,
          message: "Admin session expired. Please login again."
        });
      }
    }

    if (user.role === "customer" && decoded.sessionType === "customer-browser" &&
        !await validCustomerSession(user, decoded.sid)) {
      return res.status(401).json({ success: false, message: "Customer session expired." });
    }

    // Always use current database role
    req.user = {
      userId: user._id.toString(),
      ...(["superadmin", "admin"].includes(user.role)
        ? { sessionId: decoded.sid, portal: decoded.portal }
        : {}),
      role: user.role,
      staffAccessMode: user.staffAccessMode || "STANDARD",
      name: user.name,
      phone: user.phone,
    };

    next();

  } catch (error) {
    console.error("Authentication Error:", error.message);

    if (customerToken && !(error instanceof jwt.JsonWebTokenError) && error.name !== "CastError") {
      return res.status(503).json({
        success: false, message: "Authentication temporarily unavailable. Please retry."
      });
    }

    return res.status(401).json({
      success: false,
      message: "Invalid or expired login session.",
    });
  }
};

// =================================
// CHECK USER ROLE
// =================================

const authorize = (...roles) => {
  return (req, res, next) => {

    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to access this resource.",
      });
    }

    next();
  };
};

module.exports = {
  protect,
  authorize,
};
