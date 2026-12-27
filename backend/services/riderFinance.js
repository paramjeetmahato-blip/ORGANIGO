const mongoose = require("mongoose");

const Earning = require("../models/RiderEarning");
const Wallet = require("../models/RiderWallet");
const Withdrawal = require("../models/RiderWithdrawal");
const Settings = require("../models/RiderEarningSettings");

const {
  DEFAULT_RATES,
} = require("../config/riderEarnings");

function check(condition, message, status = 400) {
  if (!condition) {
    const error = new Error(message);
    error.status = status;
    throw error;
  }
}

function walletScope(profile) {
  return {
    riderId: profile.userId,
    organizationId: profile.organizationId,
    branchId: profile.branchId,
  };
}

async function getRates(scope, session = null) {
  const settings = await Settings.findOne({
    organizationId: scope.organizationId,
    branchId: scope.branchId,
  }).session(session);

  return {
    rates: Object.fromEntries(
      Object.keys(DEFAULT_RATES).map(key => [
        key,
        settings?.[key] ?? DEFAULT_RATES[key],
      ])
    ),
    revision: settings?.revision ?? 0,
  };
}

async function getSummary(profile) {
  const scope = walletScope(profile);

  const offset = 330 * 60000;
  const local = new Date(Date.now() + offset);

  const dayStart = new Date(
    Date.UTC(
      local.getUTCFullYear(),
      local.getUTCMonth(),
      local.getUTCDate()
    ) - offset
  );

  const weekStart = new Date(
    dayStart.getTime() -
    ((local.getUTCDay() + 6) % 7) * 86400000
  );

  const monthStart = new Date(
    Date.UTC(
      local.getUTCFullYear(),
      local.getUTCMonth(),
      1
    ) - offset
  );

  const [wallet, earnings, withdrawals, settings, totals] =
    await Promise.all([
      Wallet.findOne(scope).lean(),

      Earning.find(scope)
        .sort({ verifiedAt: -1 })
        .limit(50)
        .lean(),

      Withdrawal.find(scope)
        .sort({ createdAt: -1 })
        .limit(50)
        .lean(),

      getRates(scope),

      Earning.aggregate([
        { $match: scope },
        {
          $group: {
            _id: null,

            todayCount: {$sum:{$cond:[{$gte:["$verifiedAt",dayStart]},1,0]}},
            todayPaise: {
              $sum: {
                $cond: [
                  { $gte: ["$verifiedAt", dayStart] },
                  "$totalPaise", 0
                ]
              }
            },

            weekPaise: {
              $sum: {
                $cond: [
                  { $gte: ["$verifiedAt", weekStart] },
                  "$totalPaise", 0
                ]
              }
            },

            monthPaise: {
              $sum: {
                $cond: [
                  { $gte: ["$verifiedAt", monthStart] },
                  "$totalPaise", 0
                ]
              }
            },

            tipsPaise: { $sum: "$tipPaise" },
            incentivesPaise: { $sum: "$incentivePaise" },
            deliveries: { $sum: 1 },
          }
        }
      ]),
    ]);

  return {
    currency: "INR",

    wallet: {
      totalEarnedPaise: wallet?.totalEarnedPaise ?? 0,
      availablePaise: wallet?.availablePaise ?? 0,
      reservedPaise: wallet?.reservedPaise ?? 0,
      totalWithdrawnPaise: wallet?.totalWithdrawnPaise ?? 0,
      totalFeesPaise: wallet?.totalFeesPaise ?? 0,
    },

    totals: totals[0] || {
      todayPaise: 0,
      weekPaise: 0,
      monthPaise: 0,
      tipsPaise: 0,
      incentivesPaise: 0,
      deliveries: 0,
    },

    earnings,
    withdrawals,
    ...settings,
  };
}

async function requestWithdrawal(profile, input) {
  const scope = walletScope(profile);

  const {
    amountPaise,
    requestKey,
    method,
    destinationLabel,
  } = input;

  check(
    Number.isSafeInteger(amountPaise) &&
    amountPaise > 0,
    "Enter a valid withdrawal amount."
  );

  check(
    typeof requestKey === "string" &&
    /^[a-zA-Z0-9-]{16,100}$/.test(requestKey),
    "Invalid request identifier."
  );

  check(
    ["UPI", "BANK"].includes(method),
    "Select a valid payout method."
  );

  check(
    typeof destinationLabel === "string" &&
    /^\d{4}$/.test(destinationLabel),
    "Enter valid payout account details."
  );

  const maskedDestination =
    method + " ending " + destinationLabel;

  let result;

  await mongoose.connection.transaction(async session => {
    const previous = await Withdrawal.findOne({
      riderId: scope.riderId,
      requestKey,
    }).session(session);

    if (previous) {
      check(
        previous.amountPaise === amountPaise &&
        previous.method === method &&
        previous.destinationLabel === maskedDestination &&
        String(previous.branchId) === String(scope.branchId) &&
        String(previous.organizationId) === String(scope.organizationId),
        "Request identifier already used.",
        409
      );

      result = previous;
      return;
    }

    const { rates } = await getRates(scope, session);

    check(
      amountPaise >= rates.minimumWithdrawalPaise,
      "Amount is below the minimum withdrawal limit."
    );

    const chargePaise = rates.withdrawalChargePaise;
    const payoutPaise = amountPaise - chargePaise;

    check(payoutPaise > 0, "Invalid payout amount.");

    const wallet = await Wallet.findOne(scope)
      .session(session);

    check(
      wallet && wallet.availablePaise >= amountPaise,
      "Insufficient available balance.",
      409
    );

    wallet.availablePaise -= amountPaise;
    wallet.reservedPaise += amountPaise;

    await wallet.save({ session });

    [result] = await Withdrawal.create([{
      ...scope,
      requestKey,
      amountPaise,
      chargePaise,
      payoutPaise,
      method,
      destinationLabel: maskedDestination,
      status: "PENDING",
    }], { session });
  });

  return result;
}

// Called only after the assigned rider wins the guarded delivery update.
async function creditDelivery(order, actorId, verifiedAt, session) {
  check(session?.inTransaction() && actorId && String(order.riderId) === String(actorId),
    "Invalid delivery credit.", 409);
  const { organizationId, branchId } = order.store;
  const scope = { riderId: order.riderId, organizationId, branchId };
  const { rates, revision } = await getRates(scope, session);
  const distanceMeters = Math.round((order.deliveryDistance ?? 0) * 1000);
  const tipPaise = order.charges?.tip ?? 0;
  check(Number.isSafeInteger(tipPaise) && tipPaise >= 0 && tipPaise <= Math.round(order.total * 100),
    "Invalid order tip.", 409);
  // All credits for this rider and branch write the same wallet in this transaction.
  let targetBonusPaise = 0;
  if (rates.dailyTarget) {
    const offset = 330 * 60000;
    const start = Math.floor((new Date(verifiedAt).getTime()+offset)/86400000)*86400000-offset;
    const today = {...scope, verifiedAt:{$gte:new Date(start), $lt:new Date(start+86400000)}};
    const count = await Earning.countDocuments(today).session(session);
    if (count + 1 === rates.dailyTarget &&
        !await Earning.exists({...today,targetBonusPaise:{$gt:0}}).session(session)) {
      targetBonusPaise = rates.targetBonusPaise;
    }
  }
  const incentivePaise = rates.perDropPaise + targetBonusPaise;
  const amounts = require("../config/riderEarnings").calculateEarnings({
    distanceMeters, tipPaise, rates, incentivePaise
  });
  // The unique orderId index is a second guard against duplicate credits.
  await Earning.create([{
    ...scope, ...amounts, targetBonusPaise, orderId: order._id, distanceMeters,
    rateRevision: revision, verifiedBy: actorId, verifiedAt
  }], { session });
  const wallet = await Wallet.findOne(scope).session(session) || new Wallet(scope);
  wallet.totalEarnedPaise += amounts.totalPaise;
  wallet.availablePaise += amounts.totalPaise;
  await wallet.save({ session });
}

module.exports = {
  creditDelivery,
  getRates,
  getSummary,
  walletScope,
  requestWithdrawal,
};
