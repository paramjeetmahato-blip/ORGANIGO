const testerSessionValid = require("./testerSessionValid");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { validateAdminSession } = require("../utils/adminSessionService");

// =================================
// VERIFY LOGIN TOKEN + DATABASE USER
// =================================

const protect = async (req, res, next) => {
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

    // Get latest user from MongoDB
    const user = await User.findById(decoded.userId).select(
      "_id name phone email role isActive passwordChangedAt +testerInvite"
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

    if (user.role === "superadmin") {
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
        decoded.sid
      );

      if (!validSession) {
        return res.status(401).json({
          success: false,
          message: "Super Admin session expired. Please login again."
        });
      }
    }

    // Always use current database role
    req.user = {
      userId: user._id.toString(),
      ...(user.role === "superadmin"
        ? { sessionId: decoded.sid }
        : {}),
      role: user.role,
      name: user.name,
      phone: user.phone,
    };

    next();

  } catch (error) {
    console.error("Authentication Error:", error.message);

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