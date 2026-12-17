const crypto = require("node:crypto");

// RFC 6238, 30-second counters and six digits for Google Authenticator.
function decodeBase32(value) {
  if (typeof value !== "string" || !/^[A-Z2-7]{32}$/.test(value)) throw new Error("Invalid key");
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bits = [...value].map(c => alphabet.indexOf(c).toString(2).padStart(5,"0")).join("");
  return Buffer.from(bits.match(/.{8}/g).map(byte => parseInt(byte,2)));
}

function verify(secret, otp, now = Date.now()) {
  if (typeof otp !== "string" || !/^\d{6}$/.test(otp)) return -1;
  const key = decodeBase32(secret);
  const current = Math.floor(now / 30000);
  for (const counter of [current, current-1, current+1]) {
    if (counter < 0) continue;
    const buf = Buffer.alloc(8);
    buf.writeBigUInt64BE(BigInt(counter));
    const mac = crypto.createHmac("sha1", key).update(buf).digest();
    const n = (mac.readUInt32BE(mac[19] & 15) & 0x7fffffff) % 1000000;
    if (crypto.timingSafeEqual(Buffer.from(String(n).padStart(6,"0")), Buffer.from(otp))) return counter;
  }
  return -1;
}

function key() {
  return crypto.hkdfSync("sha256", Buffer.from(
    process.env.ADMIN_TOTP_ENCRYPTION_KEY ||
    process.env.JWT_SECRET
  ), Buffer.alloc(0), "organigo-admin-totp-v1", 32);
}
function seal(secret, phone) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(Buffer.from(phone));
  return Buffer.concat([iv, cipher.update(secret,"ascii"), cipher.final(), cipher.getAuthTag()]).toString("base64");
}
function open(encoded, phone) {
  const data = Buffer.from(encoded,"base64");
  const cipher = crypto.createDecipheriv("aes-256-gcm", key(), data.subarray(0,12));
  cipher.setAAD(Buffer.from(phone));
  cipher.setAuthTag(data.subarray(-16));
  return Buffer.concat([cipher.update(data.subarray(12,-16)), cipher.final()]).toString("ascii");
}
module.exports = { verify, seal, open };
