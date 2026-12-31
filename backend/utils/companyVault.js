const crypto = require("node:crypto");
function reject(status, message) {
  throw Object.assign(new Error(message), { clientStatus: status });
}
function secret() {
  const s = process.env.COMPANY_SETTINGS_KEY;
  if (
    !/^[a-f0-9]{64}$/i.test(s || "") ||
    [process.env.JWT_SECRET, process.env.ADMIN_TOTP_ENCRYPTION_KEY].some(
      (v) => v?.toLowerCase() === s.toLowerCase(),
    )
  )
    reject(503, "Company storage key unavailable. Contact the system administrator.");
  return Buffer.from(s, "hex");
}
function vault(scope) {
  function seal(bytes, id, part) {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", secret(), iv);
    cipher.setAAD(Buffer.from(scope + ":v1:" + id + ":" + part));
    const body = Buffer.concat([cipher.update(bytes), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), body]);
  }
  function open(row, part) {
    const b = Buffer.from(row[part].value(true));
    const cipher = crypto.createDecipheriv("aes-256-gcm", secret(), b.subarray(0, 12));
    cipher.setAAD(Buffer.from(scope + ":v1:" + row._id + ":" + part));
    cipher.setAuthTag(b.subarray(12, 28));
    return Buffer.concat([cipher.update(b.subarray(28)), cipher.final()]);
  }
  return { secret, seal, open, reject };
}
module.exports = vault;
