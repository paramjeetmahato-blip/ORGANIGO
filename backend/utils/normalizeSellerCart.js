const {
  cartIdentity,
  normalizeSeller
} = require("./cartIdentity");

function check(valid, message) {
  if (!valid) {
    throw Object.assign(new Error(message), {
      customerMessage: message
    });
  }
}

function normalizeSellerCart(items) {
  check(
    Array.isArray(items) && items.length <= 200,
    "Invalid cart."
  );

  const lines = new Map();
  const totals = new Map();

  for (const item of items) {
    const productId = String(
      item?.productId || ""
    ).toLowerCase();

    const storeId = normalizeSeller(item?.storeId);
    const quantity = item?.quantity;
    const key = cartIdentity(productId, storeId);

    check(
      Number.isInteger(quantity) && quantity > 0,
      "Invalid quantity."
    );

    const total = (totals.get(productId) || 0) + quantity;

    check(total <= 100, "Maximum 100 packs per product.");

    totals.set(productId, total);

    const previous = lines.get(key);

    lines.set(key, {
      productId,
      storeId,
      quantity: (previous?.quantity || 0) + quantity
    });
  }

  check(lines.size <= 100, "Use at most 100 cart lines.");

  return [...lines.values()];
}

module.exports = { normalizeSellerCart };
