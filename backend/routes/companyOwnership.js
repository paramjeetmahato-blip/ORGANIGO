const express = require("express");
const mongoose = require("mongoose");
const { recordSecurityEvent } = require("../utils/securityAuditService");
const { secret, seal, open, reject } = require("../utils/companyVault")("ownership");
const router = express.Router();
const db = (name) => mongoose.connection.db.collection(name);
const limit = 5 * 1024 * 1024;
const roles = ["Founder", "Co-founder", "Director", "Investor", "Shareholder", "Partner"];
const keys = ["name", "roles", "email", "phone", "joined", "responsibilities", "paise", "bps"];
const conflict = () => reject(409, "Ownership changed. Close the form and refresh before editing.");
async function company(session) {
  const settings = await db("companysettings").findOne(
    { _id: "platform-company" },
    { session, projection: { organizationId: 1 } },
  );
  const id = settings?.organizationId;
  if (!id || !(await db("organizations").findOne({ _id: id }, { session, projection: { _id: 1 } })))
    reject(409, "Create your company first.");
  return id;
}
function parse(bytes) {
  if (!Buffer.isBuffer(bytes)) reject(400, "Invalid request.");
  const n = bytes.indexOf(10);
  if (n < 1 || n > 8192) reject(400, "Invalid record size.");
  let m;
  try {
    m = JSON.parse(bytes.subarray(0, n).toString());
  } catch {
    reject(400, "Invalid record.");
  }
  const expected = ["id", "version", "companyId", ...keys];
  if (
    !m ||
    typeof m !== "object" ||
    Array.isArray(m) ||
    Object.keys(m).length !== expected.length ||
    expected.some((k) => !Object.hasOwn(m, k))
  )
    reject(400, "Unexpected fields.");
  const { id, version, companyId, paise, bps, joined } = m;
  if (
    !Number.isSafeInteger(version) ||
    version < 0 ||
    typeof id !== "string" ||
    (id && !/^[a-f0-9]{24}$/.test(id)) ||
    typeof companyId !== "string"
  )
    reject(400, "Invalid ID or revision.");
  if (!Number.isSafeInteger(paise) || paise < 0 || !Number.isInteger(bps) || bps < 0 || bps > 10000)
    reject(400, "Check investment and ownership.");
  for (const [k, max] of Object.entries({
    name: 120,
    email: 254,
    phone: 10,
    joined: 10,
    responsibilities: 500,
  })) {
    if (
      typeof m[k] !== "string" ||
      m[k].length > max ||
      Array.from(m[k]).some((c) => c.charCodeAt(0) < 32)
    )
      reject(400, "Invalid " + k + ".");
    m[k] = m[k].trim();
  }
  if (
    !m.name ||
    !Array.isArray(m.roles) ||
    !m.roles.length ||
    m.roles.length > roles.length ||
    m.roles.some((r) => !roles.includes(r)) ||
    new Set(m.roles).size !== m.roles.length
  )
    reject(400, "Provide a name and valid designations.");
  if (
    (m.phone && !/^[6-9]\d{9}$/.test(m.phone)) ||
    (m.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m.email))
  )
    reject(400, "Check email or Indian mobile number.");
  if (
    joined &&
    (!/^\d{4}-\d{2}-\d{2}$/.test(joined) ||
      !Number.isFinite(Date.parse(joined)) ||
      new Date(joined).toISOString().slice(0, 10) !== joined)
  )
    reject(400, "Invalid joining date.");
  const pdf = bytes.subarray(n + 1);
  if (pdf.length > limit) reject(413, "Maximum document size is 5 MB.");
  if (
    pdf.length &&
    (!/^%PDF-[12]\.\d/.test(pdf.subarray(0, 8).toString("latin1")) ||
      !pdf.subarray(-1024).toString("latin1").trimEnd().endsWith("%%EOF"))
  )
    reject(400, "Choose a PDF document.");
  return { companyId, id, version, pdf, person: Object.fromEntries(keys.map((k) => [k, m[k]])) };
}
async function read(_id, session) {
  secret();
  const row = await db("companyownership").findOne({ _id }, { session });
  return row
    ? JSON.parse(open(row, "register").toString())
    : { version: 0, people: [], history: [], paise: 0, bps: 0 };
}
function audit(req, id, event, session) {
  return recordSecurityEvent(
    { actorId: req.user.userId, actorRole: "superadmin", event, targetId: id, outcome: "SUCCESS" },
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
    const id = await company();
    res.json({ success: true, companyId: String(id), ...(await read(id)) });
  }),
);
router.put(
  "/",
  express.raw({ type: "application/octet-stream", limit: limit + 8193, inflate: false }),
  handle(async (req, res) => {
    const { companyId, id, version, pdf, person } = parse(req.body);
    const result = await mongoose.connection.transaction(async (session) => {
      const _id = await company(session);
      if (String(_id) !== companyId) conflict();
      const reg = await read(_id, session);
      if (reg.version !== version) conflict();
      const existing = reg.people.find((p) => p.id === id);
      if (id && !existing) conflict();
      const changed = keys.filter((k) => JSON.stringify(existing?.[k]) !== JSON.stringify(person[k]));
      if (pdf.length) changed.push("document");
      if (!changed.length) reject(400, "No changes to save.");
      const bps = reg.bps - (existing?.bps || 0) + person.bps;
      const paise = reg.paise - (existing?.paise || 0) + person.paise;
      if (bps > 10000) reject(400, "Total ownership cannot exceed 100%.");
      if (!Number.isSafeInteger(paise)) reject(400, "Total investment is too large.");
      const personId = id || String(new mongoose.Types.ObjectId());
      const next = { id: personId, ...person, hasFile: Boolean(existing?.hasFile || pdf.length) };
      const people = existing ? reg.people.map((p) => (p.id === id ? next : p)) : [...reg.people, next];
      const entry = {
        personId,
        name: next.name,
        at: new Date(),
        actor: String(req.user.userId),
        created: !existing,
        beforeBps: existing?.bps || 0,
        bps: person.bps,
        beforePaise: existing?.paise || 0,
        paise: person.paise,
        changed,
      };
      const updated = {
        version: version + 1,
        people,
        bps,
        paise,
        history: [entry, ...reg.history].slice(0, 50),
      };
      const value = {
        version: updated.version,
        register: seal(JSON.stringify(updated), _id, "register"),
      };
      // A single version controls all allocations, including concurrent inserts.
      if (!version) await db("companyownership").insertOne({ _id, ...value }, { session });
      else if (
        (await db("companyownership").updateOne({ _id, version }, { $set: value }, { session }))
          .matchedCount !== 1
      )
        conflict();
      if (pdf.length) {
        const fileId = companyId + ":" + personId;
        await db("ownershipdocuments").updateOne(
          { _id: fileId },
          { $set: { pdf: seal(pdf, fileId, "pdf") } },
          { session, upsert: true },
        );
      }
      await audit(req, personId, "COMPANY_OWNERSHIP_UPDATED", session);
      return updated;
    });
    res.json({ success: true, record: result, companyId });
  }),
);
router.get(
  "/:id/document",
  handle(async (req, res) => {
    const org = await company();
    const id = req.params.id;
    if (!/^[a-f0-9]{24}$/.test(id)) reject(400, "Invalid person.");
    const row = await db("ownershipdocuments").findOne({ _id: String(org) + ":" + id });
    if (!row) reject(404, "Document unavailable.");
    const bytes = open(row, "pdf");
    if (!(await audit(req, id, "OWNERSHIP_DOCUMENT_DOWNLOADED"))) reject(503, "Audit unavailable.");
    res.set({
      "Content-Disposition": 'attachment; filename="agreement.pdf"',
      "Content-Security-Policy": "sandbox",
    });
    res.type("application/octet-stream").send(bytes);
  }),
);
router.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const status =
    err.clientStatus || (err.code === 11000 ? 409 : err.type === "entity.too.large" ? 413 : 503);
  res
    .status(status)
    .json({
      success: false,
      message: err.clientStatus
        ? err.message
        : status === 409
          ? "Refresh the ownership register."
          : status === 413
            ? "Maximum PDF size is 5 MB."
            : "Ownership unavailable. Check the company key and database.",
    });
});
module.exports = router;
