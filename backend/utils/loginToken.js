const jwt = require("jsonwebtoken");
const { matchesPortal } = require("./adminPortalPolicy");

const ROLE_TTL = Object.freeze({ superadmin: "8h", admin: "8h", rider: "12h", customer: "7d" });

function createLoginToken(user, secret, sessionId, portal) {
  if (portal !== undefined &&
      (!matchesPortal(portal, user.role) || !sessionId)) {
    throw new Error("Invalid portal session");
  }
  // Customer enrollment replaces this legacy tab token with a revocable
  // browser session. Privileged roles never receive the customer refresh cookie.
  if (!Object.hasOwn(ROLE_TTL, user.role)) throw new Error("Unknown login role");
  return jwt.sign(
    {
      userId: user._id,
      role: user.role,
      ...(portal ? { portal } : {}),
      ...(sessionId ? { sid: sessionId } : {}),
      ...(["superadmin", "admin"].includes(user.role) ? {
        pwdVersion: user.passwordChangedAt
          ? new Date(user.passwordChangedAt).getTime()
          : 0
      } : {}),
    },
    secret,
    {
      algorithm: "HS256",
      expiresIn: ROLE_TTL[user.role],
    }
  );
}

module.exports = { createLoginToken };
