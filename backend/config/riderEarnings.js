const DEFAULT_RATES = Object.freeze({
  basePaise: 2000,
  perDropPaise: 0,
  dailyTarget: 0,
  targetBonusPaise: 0,
  baseDistanceMeters: 2000,
  extraPerKmPaise: 500,
  tipPercent: 100,
  minimumWithdrawalPaise: 10000,
  withdrawalChargePaise: 0,
});

function validateRates(rates) {
  for (const key of Object.keys(DEFAULT_RATES)) {
    if (
      !Number.isSafeInteger(rates[key]) ||
      rates[key] < 0
    ) {
      throw new Error("Invalid earning rate: " + key);
    }
  }

  if (rates.dailyTarget > 500 || rates.perDropPaise > 100000 || rates.targetBonusPaise > 1000000 ||
      Boolean(rates.dailyTarget) !== Boolean(rates.targetBonusPaise)) {
    throw new Error("Set both daily target and bonus, or set both to zero. Check the incentive limits.");
  }

  if (rates.tipPercent > 100) {
    throw new Error("Invalid tip percentage");
  }

  if (rates.minimumWithdrawalPaise < 1) {
    throw new Error("Invalid minimum withdrawal");
  }

  return rates;
}

function calculateEarnings({
  distanceMeters,
  tipPaise = 0,
  incentivePaise = 0,
  rates = DEFAULT_RATES,
}) {
  validateRates(rates);

  for (const value of [
    distanceMeters,
    tipPaise,
    incentivePaise,
  ]) {
    if (!Number.isSafeInteger(value) || value < 0) {
      throw new Error("Invalid earning calculation input");
    }
  }

  const extraMeters = Math.max(
    0,
    distanceMeters - rates.baseDistanceMeters
  );

  const distancePaise = Math.round(
    extraMeters * rates.extraPerKmPaise / 1000
  );

  const riderTipPaise = Math.round(
    tipPaise * rates.tipPercent / 100
  );

  const totalPaise =
    rates.basePaise +
    distancePaise +
    riderTipPaise +
    incentivePaise;

  if (!Number.isSafeInteger(totalPaise)) {
    throw new Error("Earning amount exceeds supported range");
  }

  return {
    basePaise: rates.basePaise,
    distancePaise,
    tipPaise: riderTipPaise,
    incentivePaise,
    totalPaise,
  };
}

module.exports = {
  DEFAULT_RATES,
  validateRates,
  calculateEarnings,
};
