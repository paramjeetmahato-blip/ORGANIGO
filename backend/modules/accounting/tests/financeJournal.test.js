const {
  test,
  before,
  after
} = require("node:test");

const assert = require("node:assert/strict");
const mongoose = require("mongoose");

const {
  MongoMemoryReplSet
} = require("mongodb-memory-server");

const Account = require("../models/FinanceAccount");
const Journal = require("../models/FinanceJournal");
const User = require("../../../models/User");

const {
  initializeAccounts,
  postJournal,
  reverseJournal
} = require("../services/financeJournal");

let replica;
let ownerId;
let customerId;
let bank;
let capital;
let posted;

before(async () => {
  replica = await MongoMemoryReplSet.create({
    replSet: { count: 1 }
  });

  await mongoose.connect(replica.getUri(), {
    dbName: "organigo_finance_isolated_test"
  });

  ownerId = new mongoose.Types.ObjectId();
  customerId = new mongoose.Types.ObjectId();

  await User.collection.insertMany([
    {
      _id: ownerId,
      name: "Finance Test Owner",
      phone: "9000000001",
      role: "superadmin",
      isActive: true
    },
    {
      _id: customerId,
      name: "Finance Test Customer",
      phone: "9000000002",
      role: "customer",
      isActive: true
    }
  ]);
});

after(async () => {
  await mongoose.disconnect();
  if (replica) await replica.stop();
});

function opening(reference = "OPENING-TEST-001") {
  return {
    reference,
    source: "OPENING_BALANCE",
    description: "Test opening capital",
    lines: [
      {
        accountId: bank._id,
        debitPaise: 5000000,
        creditPaise: 0
      },
      {
        accountId: capital._id,
        debitPaise: 0,
        creditPaise: 5000000
      }
    ]
  };
}

test("Finance integration and security", async t => {

  await t.test("Customer cannot initialize accounts", async () => {
    await assert.rejects(
      initializeAccounts(customerId),
      /access denied/i
    );
  });

  await t.test("Initialize 40 financial accounts", async () => {
    await initializeAccounts(ownerId);

    assert.equal(
      await Account.countDocuments(),
      40
    );

    bank = await Account.findOne({code:"1010"});
    capital = await Account.findOne({code:"3000"});

    assert.ok(bank);
    assert.ok(capital);
  });

  await t.test("Repeated initialization creates no duplicates", async () => {
    await initializeAccounts(ownerId);

    assert.equal(
      await Account.countDocuments(),
      40
    );
  });

  await t.test("Unauthorized journal posting rejected", async () => {
    await assert.rejects(
      postJournal(opening(), customerId),
      /access denied/i
    );
  });

  await t.test("Valid opening balance posted", async () => {
    posted = await postJournal(opening(), ownerId);

    assert.ok(posted._id);
    assert.equal(await Journal.countDocuments(), 1);
  });

  await t.test("Duplicate reference rejected", async () => {
    await assert.rejects(
      postJournal(opening(), ownerId)
    );

    assert.equal(await Journal.countDocuments(), 1);
  });

  await t.test("Unbalanced posting rejected", async () => {
    const input = opening("OPENING-INVALID");
    input.lines[1].creditPaise = 100;

    await assert.rejects(
      postJournal(input, ownerId),
      /balance/i
    );

    assert.equal(await Journal.countDocuments(), 1);
  });

  await t.test("Unknown account rejected", async () => {
    const input = opening("OPENING-UNKNOWN");

    input.lines[0].accountId =
      new mongoose.Types.ObjectId();

    await assert.rejects(
      postJournal(input, ownerId),
      /invalid or inactive account/i
    );
  });

  await t.test("Inactive account rejected", async () => {
    await Account.updateOne(
      {_id:bank._id},
      {$set:{isActive:false}}
    );

    try {
      await assert.rejects(
        postJournal(
          opening("OPENING-INACTIVE"),
          ownerId
        ),
        /invalid or inactive account/i
      );
    } finally {
      await Account.updateOne(
        {_id:bank._id},
        {$set:{isActive:true}}
      );
    }
  });

  await t.test("Unsupported posting source rejected", async () => {
    const input = opening("OPENING-PAYMENT");
    input.source = "PAYMENT";

    await assert.rejects(
      postJournal(input, ownerId),
      /source not enabled/i
    );
  });

  await t.test("Posted journal update rejected", async () => {
    await assert.rejects(
      Journal.updateOne(
        {_id:posted._id},
        {$set:{description:"Changed"}}
      ),
      /cannot be modified/i
    );
  });

  await t.test("Posted journal deletion rejected", async () => {
    await assert.rejects(
      Journal.deleteOne({_id:posted._id}),
      /cannot be modified or deleted/i
    );
  });

  await t.test("Unauthorized reversal rejected", async () => {
    await assert.rejects(
      reverseJournal(
        posted._id,
        "Unauthorized reversal",
        customerId
      ),
      /access denied/i
    );
  });

  await t.test("Valid reversal preserves original journal", async () => {
    const reversal = await reverseJournal(
      posted._id,
      "Correct opening balance",
      ownerId
    );

    assert.equal(
      String(reversal.reversalOf),
      String(posted._id)
    );

    assert.equal(
      reversal.lines[0].creditPaise,
      5000000
    );

    assert.equal(
      reversal.lines[1].debitPaise,
      5000000
    );

    assert.equal(await Journal.countDocuments(), 2);
  });

  await t.test("Duplicate reversal rejected", async () => {
    await assert.rejects(
      reverseJournal(
        posted._id,
        "Second reversal attempt",
        ownerId
      ),
      /already reversed/i
    );

    assert.equal(await Journal.countDocuments(), 2);
  });

  await t.test("Original and reversal net balance is zero", async () => {
    const journals = await Journal.find();
    const balances = new Map();

    for (const journal of journals) {
      for (const line of journal.lines) {
        const key = String(line.accountId);

        balances.set(
          key,
          (balances.get(key) || 0) +
          line.debitPaise -
          line.creditPaise
        );
      }
    }

    for (const balance of balances.values()) {
      assert.equal(balance, 0);
    }
  });
});
