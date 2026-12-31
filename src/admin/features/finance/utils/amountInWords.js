const small = [
  "Zero", "One", "Two", "Three", "Four",
  "Five", "Six", "Seven", "Eight", "Nine",
  "Ten", "Eleven", "Twelve", "Thirteen",
  "Fourteen", "Fifteen", "Sixteen",
  "Seventeen", "Eighteen", "Nineteen"
];

const tens = [
  "", "", "Twenty", "Thirty", "Forty",
  "Fifty", "Sixty", "Seventy", "Eighty",
  "Ninety"
];

function words(n) {
  if (n < 20n) return small[Number(n)];

  if (n < 100n) {
    return tens[Number(n / 10n)] +
      (n % 10n ? " " + words(n % 10n) : "");
  }

  const units = [
    [100000000000n, "Kharab"],
    [1000000000n, "Arab"],
    [10000000n, "Crore"],
    [100000n, "Lakh"],
    [1000n, "Thousand"],
    [100n, "Hundred"]
  ];

  for (const [value, label] of units) {
    if (n >= value) {
      return words(n / value) + " " + label +
        (n % value ? " " + words(n % value) : "");
    }
  }

  throw Error("Invalid amount.");
}

export function amountInWords(paise) {
  if (
    typeof paise !== "bigint" &&
    typeof paise !== "string" &&
    !(typeof paise === "number" &&
      Number.isSafeInteger(paise))
  ) {
    throw Error("Invalid paise amount.");
  }

  if (!/^[0-9]{1,20}$/.test(String(paise))) {
    throw Error("Invalid paise amount.");
  }

  const amount = BigInt(paise);
  const rupees = amount / 100n;
  const remainder = amount % 100n;

  return "Rupees " + words(rupees) +
    (remainder
      ? " and " + words(remainder) + " Paise"
      : "") +
    " Only";
}
