const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const Member = require("../models/OrganizationMember");
const User = require("../models/User");
const Audit = require("../models/SecurityAudit");
const router = require("../routes/storeAdmins");
const update = router.stack.find(layer =>
  layer.route?.path === "/:id/permissions"
).route.stack[0].handle;

for (const scenario of ["success", "audit failure", "owner permission", "packing restriction"]) {
  test("Employee permissions: " + scenario, async t => {
    const id = "a".repeat(24);
    const actor = "b".repeat(24);
    const session = {};
    const calls = [];
    const member = {
      _id: id, userId: "c".repeat(24), status: "ACTIVE",
      async save(options) {
        assert.equal(options.session, session);
        calls.push("save");
      }
    };
    t.mock.method(mongoose.connection, "transaction", async callback => {
      const result = await callback(session);
      calls.push("commit");
      return result;
    });
    t.mock.method(Member, "findOne", () => ({ session: async () => member }));
    t.mock.method(User, "exists", () => ({ session: async () => true }));
    t.mock.method(Audit, "create", async ([entry], options) => {
      assert.equal(options.session, session);
      await new Audit(entry).validate();
      assert.equal(entry.actorId, actor);
      assert.equal(entry.targetId, id);
      assert.equal(entry.event, "PERMISSION_CHANGED");
      calls.push("audit");
      if (scenario === "audit failure") throw new Error("unavailable");
    });
    const res = {
      code: 200,
      status(code) { this.code = code; return this; },
      json(data) { this.data = data; }
    };
    await update({params: {id}, user: {userId: actor}, body: {
      role: scenario === "packing restriction" ? "PACKING_STAFF" : "STORE_MANAGER",
      permissionMode: "CUSTOM",
      permissions: [scenario === "owner permission" ? "MANAGE_ORGANIZATION" : "VIEW_REPORTS"]
    }}, res);
    if (scenario === "success") {
      assert.deepEqual(calls, ["save", "audit", "commit"]);
      assert.deepEqual(res.data.effectivePermissions, ["VIEW_REPORTS"]);
    } else if (scenario === "audit failure") {
      assert.equal(res.code, 500);
      assert.deepEqual(calls, ["save", "audit"]);
    } else {
      assert.equal(res.code, 400);
      assert.deepEqual(calls, []);
    }
  });
}

