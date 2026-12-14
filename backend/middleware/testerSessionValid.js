const User = require("../models/User");

module.exports = async function testerSessionValid(user) {
  if (!user.testerInvite) return true;
  if (User.db.name !== "organigo_testing" || process.env.OTP_DEV_MODE !== "true" ||
      !(process.env.TEST_LOGIN_KEY?.length >= 32)) return false;
  return Boolean(await User.db.collection("tester_invites").findOne({
    _id: user.testerInvite, phone: user.phone, active: true, expires: { $gt: new Date() }
  }));
};
