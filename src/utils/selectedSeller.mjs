export function bindSelectedSeller(product, sellerId) {
  if (!product) return null;

  if (!sellerId) {
    return {
      ...product,
      requestedStoreId: null
    };
  }

  if (
    !/^STR-[A-F0-9]{24}$/.test(sellerId) ||
    product.isPartner !== true ||
    product.storeId !== sellerId
  ) {
    return null;
  }

  return {
    ...product,
    requestedStoreId: sellerId
  };
}
