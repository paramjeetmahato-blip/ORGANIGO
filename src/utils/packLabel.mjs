function weight(g) {
  return g >= 1000 ? (g / 1000) + " kg" : g + " g";
}

export function packLabel(unit, count = 1) {
  if (typeof unit !== "string" || !Number.isSafeInteger(count) || count < 1) return unit;
  const match = unit.match(/^([\d.]+) kg \| (.+)$/);
  if (!match) return unit;
  const parts = match[2].split(", ").map(part => part.match(/^(.+) (\d+) g$/));
  if (parts.some(part => !part || !Number(part[2]))) return unit;
  const grams = parts.reduce((sum, part) => sum + Number(part[2]), 0);
  if (grams !== Number(match[1]) * 1000) return unit;
  return [weight(grams * count), ...parts.map(([, name, g]) => name + " " + weight(g * count))].join(" · ");
}
