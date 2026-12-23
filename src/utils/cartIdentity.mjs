export function cartProductId(item) {
  return String(
    item?.productId || item?._id || item?.id || ""
  ).split(":")[0].toLowerCase();
}

export function cartSellerId(item) {
  return item?.requestedStoreId || null;
}

export function cartIdentity(item) {
  const productId = cartProductId(item);
  const sellerId = cartSellerId(item);

  return sellerId
    ? productId + ":" + sellerId
    : productId;
}

export function cartPayload(item) {
  return {
    productId: cartProductId(item),
    storeId: cartSellerId(item),
    quantity: item.quantity
  };
}
