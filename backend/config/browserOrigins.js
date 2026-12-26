const cors = require("cors");

// CORS is a browser boundary. Route authentication remains mandatory.
module.exports = function browserOrigins(env = process.env) {
  const local = ["development", "test"].includes(env.NODE_ENV) ||
    (!env.NODE_ENV && !env.RENDER);
  const allowed = new Set();
  for (const value of (env.CORS_ORIGINS || "").split(",").map(s => s.trim()).filter(Boolean)) {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.origin !== value || value.includes("*"))
      throw new Error("CORS_ORIGINS requires exact HTTPS origins without paths");
    allowed.add(value);
  }
  const share = cors({origin:true, maxAge:600, exposedHeaders:["Retry-After"]});
  return function checkOrigin(req, res, next) {
    res.vary("Origin");
    const origin = req.headers.origin;
    if (origin === undefined) return next();
    const loopback = local && /^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::[0-9]{1,5})?$/.test(origin);
    if (!loopback && !allowed.has(origin)) {
      return res.status(403).json({success:false, message:"Browser origin not allowed."});
    }
    return share(req, res, next);
  };
};
