const PREFIXES = Object.freeze({ transaction:"TXN", delivery:"DLV", warehouse:"WH", organization: "ORG", store: "STR", product: "PRD", variant: "VAR", inventory: "INV", customer: "CUS", address: "ADR", cart: "CRT", order: "ORD", payment: "PAY", invoice: "BILL", refund: "REF", supplier: "SUP", category: "CAT", rider: "RDR", employee: "EMP", batch: "BAT" });

// Preserve the full ObjectId: no counters, truncation or migration required.
function businessId(kind, id) {
  if (!Object.hasOwn(PREFIXES, kind)) throw new TypeError("Unknown entity type");
  const value = String(id);
  if (!/^[a-fA-F0-9]{24}$/.test(value)) throw new TypeError("Invalid ObjectId");
  return PREFIXES[kind] + "-" + value.toUpperCase();
}
// Derived from Mongo's unique _id. Also works on records created before this feature.
function expose(schema,kind) {
  const options=schema.get("toJSON")||{};
  schema.set("toJSON",{...options,transform(doc,obj,opts){
    const row=options.transform?.(doc,obj,opts)||obj;
    if(row._id) row.businessId=businessId(typeof kind==="function"?kind(row):kind,row._id);
    return row;
  }});
}
module.exports = { businessId,expose };
