const mongoose = require("mongoose");
const Account = require("../models/FinanceAccount");
const Journal = require("../models/FinanceJournal");
const User = require("../../../models/User");
const chart = require("../config/chartOfAccounts");

async function assertOwner(actorId, session) {
  if (!mongoose.isValidObjectId(actorId)) {
    throw new Error("Invalid financial actor.");
  }

  const actor = await User.findOne({
    _id: actorId,
    role: "superadmin",
    isActive: true
  }).session(session).select("_id");

  if (!actor) {
    throw new Error("Financial access denied.");
  }
}

async function assertIndexes() {
  const [accounts, journals] = await Promise.all([
    Account.collection.indexes(),
    Journal.collection.indexes()
  ]);

  function unique(indexes, field, sparse = false) {
    return indexes.some(i =>
      i.unique === true &&
      Boolean(i.sparse) === sparse &&
      !i.partialFilterExpression &&
      Object.keys(i.key).length === 1 &&
      i.key[field] === 1
    );
  }


  const requestIndex = journals.some(i =>
    i.name === "company_request_unique" &&
    i.unique === true &&
    Object.keys(i.key).length === 2 &&
    i.key.companyId === 1 &&
    i.key.requestKey === 1 &&
    Object.keys(i.partialFilterExpression || {}).length === 2 &&
    i.partialFilterExpression?.companyId?.$type === "objectId" &&
    i.partialFilterExpression?.requestKey?.$type === "string"
  );

  const voucherIndex = journals.some(i =>
    i.name === "company_voucher_unique" &&
    i.unique === true &&
    Object.keys(i.key).length === 2 &&
    i.key.companyId === 1 &&
    i.key.voucherNumber === 1 &&
    Object.keys(i.partialFilterExpression || {}).length === 2 &&
    i.partialFilterExpression?.companyId?.$type === "objectId" &&
    i.partialFilterExpression?.voucherNumber?.$type === "string"
  );

  if (
    !requestIndex ||
    !voucherIndex ||
    !unique(accounts, "code") ||
    !unique(journals, "reference") ||
    !unique(journals, "reversalOf", true)
  ) {
    throw new Error("Financial indexes unavailable.");
  }
}

async function initializeAccounts(actorId) {
  await assertOwner(actorId, null);

  await Promise.all([
    Account.init(),
    Journal.init()
  ]);

  await assertIndexes();

  return mongoose.connection.transaction(async session => {
    await assertOwner(actorId, session);

    for (const [code, name, type] of chart) {
      const account = await Account.findOneAndUpdate(
        { code, companyId: { $exists: false } },
        {
          $setOnInsert: {
            code,
            name,
            type,
            isActive: true
          }
        },
        {
          upsert: true,
          returnDocument: "after",
          session,
          runValidators: true
        }
      );

      if (account.type !== type) {
        throw new Error("Account classification conflict.");
      }
    }

    return {
      success: true,
      configuredAccounts: chart.length
    };
  });
}

async function postJournal(input, actorId) {
  await assertIndexes();

  // Company journals must use the dedicated company finance service.
  if (
    !input ||
    typeof input !== "object" ||
    Object.hasOwn(input, "companyId")
  ) {
    throw new Error("Company journal requires dedicated finance service.");
  }

  // Manual opening balances only in this foundation.
  // Order, payment and tax postings need dedicated services.
  if (input.source !== "OPENING_BALANCE") {
    throw new Error("Posting source not enabled.");
  }

  if (
    typeof input.reference !== "string" ||
    !/^OPENING-[A-Z0-9-]{1,100}$/.test(input.reference) ||
    !Array.isArray(input.lines) ||
    input.lines.length < 2 ||
    input.lines.length > 100
  ) {
    throw new Error("Invalid journal request.");
  }

  for (const line of input.lines) {
    if (
      !mongoose.isValidObjectId(line.accountId) ||
      !Number.isSafeInteger(line.debitPaise) ||
      !Number.isSafeInteger(line.creditPaise)
    ) {
      throw new Error("Invalid journal line.");
    }
  }

  return mongoose.connection.transaction(async session => {
    await assertOwner(actorId, session);

    const ids = [...new Set(
      input.lines.map(line => String(line.accountId))
    )];

    const accounts = await Account.find({
      _id: { $in: ids },
      companyId: { $exists: false },
      isActive: true,
      type: { $in: ["ASSET", "LIABILITY", "EQUITY"] }
    }).session(session);

    if (accounts.length !== ids.length) {
      throw new Error("Invalid or inactive account.");
    }

    const [journal] = await Journal.create([{
      reference: input.reference,
      source: "OPENING_BALANCE",
      description: input.description,
      postingDate: new Date(),
      postedBy: actorId,
      lines: input.lines.map(line => ({
        accountId: line.accountId,
        debitPaise: line.debitPaise,
        creditPaise: line.creditPaise
      }))
    }], { session });

    return journal;
  });
}

async function reverseJournal(journalId, reason, actorId) {
  await assertIndexes();

  if (
    !mongoose.isValidObjectId(journalId) ||
    typeof reason !== "string" ||
    reason.trim().length < 5 ||
    reason.trim().length > 200
  ) {
    throw new Error("Invalid reversal request.");
  }

  return mongoose.connection.transaction(async session => {
    await assertOwner(actorId, session);

    // Legacy service cannot reverse company-specific journals.
    const original = await Journal.findOne({
      _id: journalId,
      companyId: { $exists: false }
    }).session(session);

    if (!original || original.source !== "OPENING_BALANCE") {
      throw new Error("Journal cannot be reversed.");
    }

    const existing = await Journal.findOne({
      reversalOf: original._id
    }).session(session);

    if (existing) {
      throw new Error("Journal already reversed.");
    }

    const [reversal] = await Journal.create([{
      reference: "REV-" + original._id,
      source: "REVERSAL",
      description: reason.trim(),
      postingDate: new Date(),
      postedBy: actorId,
      reversalOf: original._id,
      cityId: original.cityId,
      branchId: original.branchId,
      lines: original.lines.map(line => ({
        accountId: line.accountId,
        debitPaise: line.creditPaise,
        creditPaise: line.debitPaise
      }))
    }], { session });

    return reversal;
  });
}

module.exports = {
  assertOwner,
  initializeAccounts,
  postJournal,
  reverseJournal,
  assertIndexes
};
