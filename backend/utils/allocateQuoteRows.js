const { cartIdentity } = require("./cartIdentity");

function check(condition) {
  if (!condition) {
    const message =
      "Cart allocation changed. Refresh your cart.";
    const error = new Error(message);
    error.customerMessage = message;
    throw error;
  }
}

function allocateQuoteRows(batch, rows, store) {
  const allocations = new Map();
  const identities = new Set();

  for (const item of batch) {
    const productId = String(item.productId);
    const requestedStoreId =
      item.requestedStoreId || null;

    const identity = cartIdentity(
      productId,
      requestedStoreId
    );

    check(!identities.has(identity));
    check(item.available === true);
    check(item.storeId === store.code);
    check(
      !requestedStoreId ||
      requestedStoreId === store.code
    );
    check(
      Number.isSafeInteger(item.quantity) &&
      item.quantity > 0
    );

    identities.add(identity);

    if (!allocations.has(productId)) {
      allocations.set(productId, []);
    }

    allocations.get(productId).push(item);
  }

  const displayRows = [];

  for (const row of rows) {
    const productId = String(row.productId);
    const originals = allocations.get(productId);

    check(originals?.length);

    const quantity = originals.reduce(
      (sum, item) => sum + item.quantity,
      0
    );

    check(quantity === row.quantity);

    for (const original of originals) {
      displayRows.push({
        ...row,
        quantity: original.quantity,
        requestedStoreId:
          original.requestedStoreId || null,
        storeId: store.code,
        storeName: store.name
      });
    }

    allocations.delete(productId);
  }

  check(allocations.size === 0);

  return displayRows;
}

module.exports = { allocateQuoteRows };
