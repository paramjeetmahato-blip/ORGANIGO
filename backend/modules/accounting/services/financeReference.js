const crypto = require("node:crypto");
const mongoose = require("mongoose");

function generateReference(companyId, postingDate = new Date()) {
  if (!mongoose.isObjectIdOrHexString(companyId)) {
    throw new Error("Invalid reference company.");
  }

  if (
    !(postingDate instanceof Date) ||
    !Number.isFinite(postingDate.getTime())
  ) {
    throw new Error("Invalid posting date.");
  }

  const ist = new Date(
    postingDate.getTime() + 330 * 60000
  );

  const year = ist.getUTCFullYear();

  const unique = crypto
    .randomUUID()
    .replace(/-/g, "")
    .toUpperCase();

  return `TXN-${year}-${unique}`;
}

function validateRequestKey(key) {
  return (
    typeof key === "string" &&
    /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(key)
  );
}

function requestFingerprint(metadata, pdf = Buffer.alloc(0)) {
  return crypto
    .createHash("sha256")
    .update(JSON.stringify(metadata))
    .update("\n")
    .update(pdf)
    .digest("hex");
}

module.exports = {
  generateReference,
  validateRequestKey,
  requestFingerprint
};
