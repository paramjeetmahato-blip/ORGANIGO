const express = require("express");
const mongoose = require("mongoose");
const { recordSecurityEvent } = require("../utils/securityAuditService");
const router = express.Router();
const collection = () => mongoose.connection.db.collection("companycompliance");
const limit = 5 * 1024 * 1024;
const kinds = ["company", "trademark", "food", "gst", "trade", "udyam"];
const statuses = ["planned", "submitted", "action", "issued", "rejected", "inactive", "na"];

const {secret,seal,open,reject}=require("../utils/companyVault")("compliance");
function view(row) {
  return {
    ...JSON.parse(open(row, "details").toString()),
    id: String(row._id),
    version: row.version,
    updatedAt: row.updatedAt,
    hasFile: row.hasFile,
  };
}
function objectId(id) {
  if (typeof id !== "string" || !/^[a-f0-9]{24}$/.test(id)) reject(400, "Invalid record ID.");
  return new mongoose.Types.ObjectId(id);
}
// One UTF-8 JSON line followed by optional PDF bytes, committed together.
function parse(bytes) {
  if (!Buffer.isBuffer(bytes)) reject(400, "Invalid request.");
  const n = bytes.indexOf(10);
  if (n < 1 || n > 4096) reject(400, "Invalid record length.");
  let m;
  try {
    m = JSON.parse(bytes.subarray(0, n).toString());
  } catch {
    reject(400, "Invalid record.");
  }
  const keys = ["id", "version", "kind", "label", "status", "reference", "number", "due"];
  if (
    !m ||
    Object.keys(m).length !== keys.length ||
    keys.some((k) =>
      k === "version" ? !Number.isSafeInteger(m[k]) || m[k] < 0 : typeof m[k] !== "string",
    )
  )
    reject(400, "Invalid record fields.");
  const { id, version, kind, status, due } = m;
  const label = m.label.trim(),
    reference = m.reference.trim(),
    number = m.number.trim();
  if (
    !kinds.includes(kind) ||
    !statuses.includes(status) ||
    !label ||
    label.length > 100 ||
    [reference, number].some((v) => v.length > 80) ||
    /[\x00-\x1f\x7f]/u.test(label + reference + number)
  )
    reject(400, "Check the category, status, name and reference numbers.");
  if (status === "submitted" && !reference) reject(400, "Enter the application reference.");
  if (status === "issued" && !number) reject(400, "Enter the issued registration or licence number.");
  if (
    due &&
    (!/^\d{4}-\d{2}-\d{2}$/.test(due) ||
      !Number.isFinite(Date.parse(due)) ||
      new Date(due).toISOString().slice(0, 10) !== due)
  )
    reject(400, "Invalid follow-up date.");
  if (!id && version !== 0) reject(400, "Invalid version.");
  const pdf = bytes.subarray(n + 1);
  if (pdf.length > limit) reject(413, "Maximum certificate size is 5 MB.");
  if (
    pdf.length &&
    (!/^%PDF-[12]\.\d/.test(pdf.subarray(0, 8).toString("latin1")) ||
      !pdf.subarray(-1024).toString("latin1").trimEnd().endsWith("%%EOF"))
  )
    reject(400, "Select a PDF certificate.");
  return {
    _id: id ? objectId(id) : new mongoose.Types.ObjectId(),
    create: !id,
    version,
    details: { kind, label, reference, number, status, due },
    pdf,
  };
}
function audit(req, id, event, session) {
  return recordSecurityEvent(
    { actorId: req.user.userId, actorRole: "superadmin", targetId: id, event, outcome: "SUCCESS" },
    req,
    session,
  );
}
router.use((req, res, next) => {
  res.set({ "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" });
  if (
    req.user?.role !== "superadmin" ||
    req.user.portal !== "super-admin" ||
    !mongoose.isObjectIdOrHexString(req.user.userId)
  )
    return res.status(403).json({ success: false, message: "Super Admin required." });
  next();
});
const handle = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);
router.get(
  "/",
  handle(async (req, res) => {
    secret();
    const rows = await collection()
      .find({}, { projection: { pdf: 0 } })
      .sort({ updatedAt: -1 })
      .toArray();
    res.json({ success: true, records: rows.map(view) });
  }),
);
router.put(
  "/",
  express.raw({ type: "application/octet-stream", limit: limit + 4097, inflate: false }),
  handle(async (req, res) => {
    const { _id, version, create, details, pdf } = parse(req.body);
    const update = {
      version: version + 1,
      updatedAt: new Date(),
      details: seal(JSON.stringify(details), _id, "details"),
    };
    if (pdf.length) update.pdf = seal(pdf, _id, "pdf");
    const result = await mongoose.connection.transaction(async (session) => {
      if (create) {
        // Avoid mixing deployment keys in one register.
        const existing = await collection().findOne({}, { session, projection: { details: 1 } });
        if (existing) open(existing, "details");
      }
      const prev = create
        ? null
        : await collection().findOne({ _id }, { session, projection: { pdf: 0 } });
      if (!create && (!prev || prev.version !== version))
        reject(409, "Record changed. Close and refresh before editing.");
      if (prev && view(prev).kind !== details.kind) reject(400, "Category cannot change.");
      const row = { ...update, hasFile: Boolean(pdf.length || prev?.hasFile) };
      if (create) await collection().insertOne({ _id, ...row }, { session });
      else {
        const saved = await collection().updateOne({ _id, version }, { $set: row }, { session });
        if (saved.matchedCount !== 1) reject(409, "Record changed. Refresh before editing.");
      }
      await audit(
        req,
        _id,
        pdf.length ? "COMPLIANCE_CERTIFICATE_SAVED" : "COMPLIANCE_RECORD_SAVED",
        session,
      );
      return {
        ...details,
        id: String(_id),
        version: row.version,
        updatedAt: row.updatedAt,
        hasFile: row.hasFile,
      };
    });
    res.status(create ? 201 : 200).json({ success: true, record: result });
  }),
);
router.get(
  "/:id/certificate",
  handle(async (req, res) => {
    const _id = objectId(req.params.id);
    const row = await collection().findOne({ _id });
    if (!row?.pdf) reject(404, "No certificate attached.");
    const bytes = open(row, "pdf");
    if (!(await audit(req, _id, "COMPLIANCE_CERTIFICATE_DOWNLOADED")))
      reject(503, "Audit unavailable. Retry later.");
    res.set({
      "Content-Disposition": 'attachment; filename="certificate.pdf"',
      "Content-Security-Policy": "sandbox",
    });
    res.type("application/octet-stream").send(bytes);
  }),
);
router.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const large = err.type === "entity.too.large";
  res
    .status(large ? 413 : err.clientStatus || 503)
    .json({
      success: false,
      message: large
        ? "Maximum PDF size is 5 MB."
        : err.clientStatus
          ? err.message
          : "Compliance storage unavailable. Check the company key and connection.",
    });
});
module.exports = router;
