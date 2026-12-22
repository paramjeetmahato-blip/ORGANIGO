const jwt = require("jsonwebtoken");

function createLoginToken(user, secret, sessionId) {
  return jwt.sign(
    {
      userId: user._id,
      role: user.role,
      ...(sessionId ? { sid: sessionId } : {}),
      ...(user.role === "superadmin" ? {
        pwdVersion: user.passwordChangedAt
          ? new Date(user.passwordChangedAt).getTime()
          : 0
      } : {}),
    },
    secret,
    {
      algorithm: "HS256",
      expiresIn: user.role === "superadmin" ? "8h" : "7d",
    }
  );
}

module.exports = { createLoginToken };
