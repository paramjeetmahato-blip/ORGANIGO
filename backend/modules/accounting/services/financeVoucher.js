const mongoose = require("mongoose");

const TYPES = Object.freeze({
  CAPITAL_IN: "REC",
  MANUAL_INCOME: "REC",
  CAPITAL_OUT: "PAY",
  EXPENSE: "PAY",
  FUNDS_TRANSFER: "CON",
  OPENING_BALANCE: "JRN",
  GENERAL_JOURNAL: "JRN",
  PURCHASE: "JRN",
  PURCHASE_RETURN: "JRN",
  ORDER_COGS: "JRN",
  SUPPLIER_PAYMENT: "PAY",
  REVERSAL: "REV"
});

function financialYear(date) {
  if (!(date instanceof Date) ||
      !Number.isFinite(date.getTime())) {
    throw new Error("Invalid posting date.");
  }

  const ist = new Date(
    date.getTime() + 330 * 60000
  );

  const year = ist.getUTCFullYear();
  const month = ist.getUTCMonth();

  const start = month >= 3
    ? year
    : year - 1;

  return start + "-" +
    String(start + 1).slice(-2);
}

async function allocateVoucher({
  companyId,
  source,
  postingDate,
  session
}) {
  if (!session?.inTransaction()) {
    throw new Error(
      "Voucher requires an active transaction."
    );
  }

  if (!mongoose.isObjectIdOrHexString(companyId)) {
    throw new Error("Invalid voucher company.");
  }

  const voucherType = Object.hasOwn(TYPES, source)
    ? TYPES[source]
    : null;

  if (!voucherType) {
    throw new Error("Unsupported voucher source.");
  }

  const year = financialYear(postingDate);

  const key = [
    String(companyId),
    year,
    voucherType
  ].join(":");

  const counter = await mongoose.connection.db
    .collection("financevouchercounters")
    .findOneAndUpdate(
      { _id: key },
      { $inc: { sequence: 1 } },
      {
        upsert: true,
        returnDocument: "after",
        includeResultMetadata: false,
        session
      }
    );

  const sequence = counter?.sequence;

  if (!Number.isSafeInteger(sequence) ||
      sequence < 1) {
    throw new Error("Invalid voucher sequence.");
  }

  return {
    voucherType,
    financialYear: year,
    voucherSequence: sequence,
    voucherNumber:
      voucherType + "/" +
      year + "/" +
      String(sequence).padStart(6, "0")
  };
}

module.exports = {
  financialYear,
  allocateVoucher
};
