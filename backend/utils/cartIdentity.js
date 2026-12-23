const SELLER_PATTERN = /^STR-[A-F0-9]{24}$/;
const PRODUCT_PATTERN = /^[a-f0-9]{24}$/;

function normalizeSeller(value) {
  if (value == null || value === "") return null;

  if (
    typeof value !== "string" ||
    !SELLER_PATTERN.test(value)
  ) {
    throw Object.assign(
      new Error("Invalid seller ID."),
      { customerMessage: "Invalid seller ID." }
    );
  }

  return value;
}

function cartIdentity(productId, storeId = null) {
  const id = String(productId || "").toLowerCase();

  if (!PRODUCT_PATTERN.test(id)) {
    throw Object.assign(
      new Error("Invalid product ID."),
      { customerMessage: "Invalid product ID." }
    );
  }

  const seller = normalizeSeller(storeId);

  return id + ":" + (seller || "AUTO");
}

module.exports = {
  normalizeSeller,
  cartIdentity
};
