"use strict";

const DAY = 86400000;

const FREQUENCIES = [
  "DAILY",
  "ALTERNATE_DAYS",
  "WEEKLY",
  "MONTHLY",
  "CUSTOM_DAYS"
];

function parseDate(value) {
  if (typeof value !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error("Use YYYY-MM-DD date format.");
  }

  const date = new Date(value + "T00:00:00.000Z");

  if (!Number.isFinite(date.getTime()) ||
      date.toISOString().slice(0, 10) !== value) {
    throw new Error("Invalid calendar date.");
  }

  return date;
}

function formatDate(date) {
  return date.toISOString().slice(0, 10);
}

function nextDeliveryDate({
  startDate,
  endDate = null,
  frequency,
  deliveryDays = [],
  afterDate = null,
  excludedDates = []
}) {
  const start = parseDate(startDate);
  const end = endDate === null ? null : parseDate(endDate);
  const after = afterDate === null ? null : parseDate(afterDate);

  if (!FREQUENCIES.includes(frequency)) {
    throw new Error("Invalid delivery frequency.");
  }

  if (end && end < start) {
    throw new Error("Invalid subscription duration.");
  }

  if (!Array.isArray(deliveryDays) ||
      deliveryDays.length > 7 ||
      new Set(deliveryDays).size !== deliveryDays.length ||
      deliveryDays.some(day =>
        !Number.isInteger(day) || day < 0 || day > 6
      )) {
    throw new Error("Invalid delivery days.");
  }

  if (frequency === "CUSTOM_DAYS"
      ? deliveryDays.length === 0
      : deliveryDays.length !== 0) {
    throw new Error("Invalid frequency and delivery days.");
  }

  if (!Array.isArray(excludedDates) ||
      excludedDates.length > 3660) {
    throw new Error("Invalid excluded dates.");
  }

  const excluded = new Set(
    excludedDates.map(value => formatDate(parseDate(value)))
  );

  const first = Math.max(
    start.getTime(),
    after ? after.getTime() + DAY : start.getTime()
  );

  for (let offset = 0; offset < 36600; offset++) {
    const date = new Date(first + offset * DAY);

    if (end && date > end) return null;

    const elapsed = (date - start) / DAY;
    let eligible = false;

    switch (frequency) {
      case "DAILY":
        eligible = true;
        break;

      case "ALTERNATE_DAYS":
        eligible = elapsed % 2 === 0;
        break;

      case "WEEKLY":
        eligible = elapsed % 7 === 0;
        break;

      case "MONTHLY": {
        const lastDay = new Date(Date.UTC(
          date.getUTCFullYear(),
          date.getUTCMonth() + 1,
          0
        )).getUTCDate();

        eligible = date.getUTCDate() ===
          Math.min(start.getUTCDate(), lastDay);
        break;
      }

      case "CUSTOM_DAYS":
        eligible = deliveryDays.includes(date.getUTCDay());
        break;
    }

    const key = formatDate(date);

    if (eligible && !excluded.has(key)) {
      return key;
    }
  }

  throw new Error("Schedule search limit exceeded.");
}

module.exports = { nextDeliveryDate };
