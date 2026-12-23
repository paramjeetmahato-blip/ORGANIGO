const {
  normalizeSellerCart
} = require("./normalizeSellerCart");

function sellerCartGroups(items) {
  const groups = new Map();

  for (const item of normalizeSellerCart(items)) {
    const key = item.storeId || "AUTO";

    if (!groups.has(key)) {
      groups.set(key, {
        storeId: item.storeId,
        items: []
      });
    }

    groups.get(key).items.push(item);
  }

  return [...groups.values()];
}

module.exports = { sellerCartGroups };
