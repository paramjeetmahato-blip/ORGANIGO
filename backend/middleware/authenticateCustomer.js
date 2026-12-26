const testerSessionValid = require("./testerSessionValid");
const jwt = require("jsonwebtoken");
const { validCustomerSession } = require("../utils/customerSessionService");
const User = require("../models/User");

const authenticateCustomer = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Please login to continue.",
      });
    }

    const token = authHeader.split(" ")[1];

    const decoded = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ["HS256"],
    });

    if (decoded.purpose || decoded.role !== "customer") {
      return res.status(403).json({
        success: false,
        message: "Customer access only.",
      });
    }

    const user = await User.findById(decoded.userId).select(
      "-password -otpHash -otpExpiresAt -otpPurpose -otpAttempts -otpLastSentAt +testerInvite"
    );

    if (!user || !user.isActive || user.role !== "customer") {
      return res.status(401).json({
        success: false,
        message: "Customer account not found or inactive.",
      });
    }

    if (!await testerSessionValid(user)) {
      return res.status(401).json({ message: "Testing access ended." });
    }
    if (decoded.sessionType === "customer-browser" && !await validCustomerSession(user, decoded.sid)) {
      return res.status(401).json({ success: false, message: "Customer session expired." });
    }
    req.user = user;

    next();

  } catch (error) {
    console.error("Customer Authentication Error:", error.message);

    if (!(error instanceof jwt.JsonWebTokenError) && error.name !== "CastError") {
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

module.exports = authenticateCustomer;
