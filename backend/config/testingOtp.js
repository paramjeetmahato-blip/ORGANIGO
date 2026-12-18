module.exports = function testingOtp(database, env = process.env) {
  return ["development", "test"].includes(env.NODE_ENV) &&
    database === "organigo_testing" && env.OTP_DEV_MODE === "true";
};
