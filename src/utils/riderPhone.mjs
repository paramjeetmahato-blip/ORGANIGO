export function riderPhone(input) {
  const digits = input.replace(/[\s()-]/g, "");
  return digits.replace(/^(?:\+91|91|0)(?=[6-9]\d{9}$)/, "");
}
