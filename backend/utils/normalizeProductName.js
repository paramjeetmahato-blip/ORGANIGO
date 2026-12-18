
function normalizeProductName(value) {
  return String(value || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/(\d)\s+(?=(?:kg|gm|g|ml|litre|liter|l|pcs|pc|pack)\b)/gi, "$1")
    .replace(/[^\p{L}\p{M}\p{N}.]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function withoutQuantity(value) {
  return normalizeProductName(
    String(value || "").replace(
      /\b\d+(?:\.\d+)?\s*(?:kg|gm|g|ml|litre|liter|l|pcs|pc|pack)\b/gi,
      " "
    )
  );
}

module.exports = normalizeProductName;
module.exports.withoutQuantity = withoutQuantity;
