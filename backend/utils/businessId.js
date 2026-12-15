const PREFIXES = Object.freeze({ organization: "ORG", store: "STR", product: "PRD", variant: "VAR", inventory: "INV", customer: "CUS", address: "ADR", cart: "CRT", order: "ORD", payment: "PAY", invoice: "BILL", refund: "REF", supplier: "SUP", category: "CAT", rider: "RDR", employee: "EMP", batch: "BAT" });

// Preserve the full ObjectId: no counters, truncation or migration required.
function businessId(kind, id) {
  if (!Object.hasOwn(PREFIXES, kind)) throw new TypeError("Unknown entity type");
  const value = String(id);
  if (!/^[a-fA-F0-9]{24}$/.test(value)) throw new TypeError("Invalid ObjectId");
  return PREFIXES[kind] + "-" + value.toUpperCase();
}
module.exports = { businessId };
