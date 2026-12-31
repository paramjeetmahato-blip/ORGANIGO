const Account = require("../models/FinanceAccount");
const {scope}=require("./financeLedgers");
const Journal = require("../models/FinanceJournal");

function invalid(message) {
  const error = new Error(message);
  error.clientStatus = 400;
  throw error;
}

function parseDay(value) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    !Number.isFinite(Date.parse(value)) ||
    new Date(value).toISOString().slice(0, 10) !== value ||
    Number(value.slice(0, 4)) < 1900 ||
    Number(value.slice(0, 4)) > 9998
  ) {
    invalid("Invalid reporting date.");
  }

  return new Date(value + "T00:00:00+05:30");
}

function parseQuery(kind, query) {
  if (!["ledger", "cash", "bank", "day"].includes(kind)) {
    invalid("Invalid financial book.");
  }

  const allowed = ["from", "to", "page"];

  if (kind === "ledger") allowed.push("account");

  if (Object.keys(query).some(key => !allowed.includes(key))) {
    invalid("Unexpected report filter.");
  }

  const from = parseDay(query.from);
  const to = parseDay(query.to);

  if (from > to) invalid("Invalid date range.");

  const end = new Date(to.getTime() + 86400000);

  if (end - from > 366 * 86400000) {
    invalid("Select a reporting period of at most 366 days.");
  }

  const raw = query.page ?? "1";

  if (typeof raw !== "string" ||
      !/^[1-9][0-9]{0,3}$/.test(raw)) {
    invalid("Invalid page.");
  }

  const code = kind === "cash" ? "1000" :
    kind === "bank" ? "1010" :
    kind === "ledger" ? query.account : null;

  if (kind === "ledger" &&
      (typeof code !== "string" ||
       !/^[0-9]{4,8}$/.test(code))) {
    invalid("Select a valid ledger account.");
  }

  return {
    kind,
    code,
    from,
    end,
    page: Number(raw),
    limit: 25
  };
}

async function sumLines(match, accountId, session) {
  const pipeline = [
    { $match: match },
    { $unwind: "$lines" }
  ];

  if (accountId) {
    pipeline.push({
      $match: { "lines.accountId": accountId }
    });
  }

  pipeline.push({
    $group: {
      _id: null,
      debit: {
        $sum: { $toDecimal: "$lines.debitPaise" }
      },
      credit: {
        $sum: { $toDecimal: "$lines.creditPaise" }
      }
    }
  });

  const [result] = await Journal.aggregate(pipeline)
    .session(session)
    .option({ maxTimeMS: 10000 });

  return {
    debit: BigInt(result?.debit.toString() || "0"),
    credit: BigInt(result?.credit.toString() || "0")
  };
}

async function buildBook(companyId, options, session) {
  if (!companyId || !session?.inTransaction()) {
    throw new Error("Protected reporting context required.");
  }

  const { kind, code, from, end, page, limit } = options;

  const accounts = await Account.find(scope(companyId))
    .select("_id code name type")
    .session(session)
    .lean();

  const account = code
    ? accounts.find(item => item.code === code)
    : null;

  if (code && !account) {
    invalid("Ledger account unavailable.");
  }

  const accountId = account?._id;

  const base = { companyId };

  if (accountId) {
    base["lines.accountId"] = accountId;
  }

  const period = {
    ...base,
    postingDate: { $gte: from, $lt: end }
  };

  const opening = accountId
    ? await sumLines({
        ...base,
        postingDate: { $lt: from }
      }, accountId, session)
    : { debit: 0n, credit: 0n };

  const totals = await sumLines(
    period, accountId, session
  );

  const openingBalance = opening.debit - opening.credit;

  const journals = await Journal.find(period)
    .select("_id reference voucherNumber source description postingDate lines reversalOf externalReference")
    .sort({ postingDate: 1, _id: 1 })
    .skip((page - 1) * limit)
    .limit(limit + 1)
    .session(session)
    .maxTimeMS(10000)
    .lean();

  const hasMore = journals.length > limit;
  const visible = journals.slice(0, limit);

  let running = openingBalance;

  if (accountId && page > 1 && visible.length) {
    const first = visible[0];

    const prior = await sumLines({
      ...period,
      $or: [
        { postingDate: { $lt: first.postingDate } },
        {
          postingDate: first.postingDate,
          _id: { $lt: first._id }
        }
      ]
    }, accountId, session);

    running += prior.debit - prior.credit;
  }

  const names = new Map(
    accounts.map(item => [String(item._id), item])
  );

  const rows = visible.map(journal => {
    const lines = journal.lines.map(line => {
      const ledger = names.get(String(line.accountId));

      if (!ledger) throw new Error("Orphan journal account.");

      return {
        code: ledger.code,
        name: ledger.name,
        debitPaise: String(line.debitPaise),
        creditPaise: String(line.creditPaise)
      };
    });

    const selected = accountId
      ? lines.filter(line => line.code === code)
      : lines;

    const debit = selected.reduce(
      (n, line) => n + BigInt(line.debitPaise), 0n
    );

    const credit = selected.reduce(
      (n, line) => n + BigInt(line.creditPaise), 0n
    );

    running += debit - credit;

    return {
      id: String(journal._id),
      reference: journal.reference,
      voucherNumber: journal.voucherNumber || null,
      source: journal.source,
      description: journal.description,
      postingDate: journal.postingDate,
      externalReference: journal.externalReference || null,
      reversalOf: journal.reversalOf || null,
      debitPaise: String(debit),
      creditPaise: String(credit),
      runningBalancePaise: accountId ? String(running) : null,
      lines
    };
  });

  if (!accountId && totals.debit !== totals.credit) {
    throw new Error("Day Book imbalance.");
  }

  return {
    success: true,
    kind,
    account: account ? {
      code: account.code,
      name: account.name,
      type: account.type
    } : null,
    page,
    hasMore,
    coverage: "POSTED_JOURNALS_ONLY",
    balanceConvention: "DEBIT_POSITIVE",
    summary: {
      openingBalancePaise: accountId
        ? String(openingBalance) : null,
      debitPaise: String(totals.debit),
      creditPaise: String(totals.credit),
      closingBalancePaise: accountId
        ? String(openingBalance + totals.debit - totals.credit)
        : null
    },
    rows
  };
}

module.exports = { parseQuery, buildBook };
