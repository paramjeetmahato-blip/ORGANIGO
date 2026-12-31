const { test } = require("node:test");
const assert = require("node:assert/strict");

const {
  financialYear,
  allocateVoucher
} = require("../services/financeVoucher");

test("Financial year follows Indian accounting calendar", () => {
  assert.equal(
    financialYear(new Date("2026-12-31T10:00:00Z")),
    "2026-27"
  );
});

test("Financial year closes on 31 March IST", () => {
  assert.equal(
    financialYear(new Date("2027-03-31T18:29:59Z")),
    "2026-27"
  );
});

test("New financial year starts on 1 April IST", () => {
  assert.equal(
    financialYear(new Date("2027-03-31T18:30:00Z")),
    "2027-28"
  );
});

test("Invalid posting date rejected", () => {
  assert.throws(
    () => financialYear(new Date("invalid")),
    /Invalid posting date/
  );
});

test("Voucher allocation outside transaction blocked", async () => {
  await assert.rejects(
    allocateVoucher({
      session: {
        inTransaction: () => false
      }
    }),
    /active transaction/
  );
});

test("Invalid voucher company rejected", async () => {
  await assert.rejects(
    allocateVoucher({
      companyId: "invalid",
      session: {
        inTransaction: () => true
      }
    }),
    /Invalid voucher company/
  );
});

test("Unsupported voucher source rejected", async () => {
  await assert.rejects(
    allocateVoucher({
      companyId: "507f1f77bcf86cd799439011",
      source: "UNKNOWN",
      postingDate: new Date(),
      session: {
        inTransaction: () => true
      }
    }),
    /Unsupported voucher source/
  );
});
