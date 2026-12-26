// Match backend/config/freshPacks.packPrice. The published price includes preparation.
export function packQuote(pack, count) {
  const saving = pack.bulkMin > 0 && count >= pack.bulkMin ? Number(pack.bulkOffPaise || 0) : 0;
  const unit = Math.round(pack.price * 100) - saving;
  const grams = Number(pack.unit?.match(/(\d+)\s*g$/i)?.[1] || 0) * count;
  return {
    price: unit / 100,
    total: unit * count / 100,
    fee: Number(pack.cuttingPaise || 0) * count / 100,
    saved: saving * count / 100,
    weight: grams ? (grams >= 1000 ? grams / 1000 + " kg" : grams + " g") : ""
  };
}

export function withQuantity(item, quantity) {
  const pack = item.packs?.find(p => p.id === item.productId);
  return { ...item, quantity, ...(pack ? { price: packQuote(pack, quantity).price } : {}) };
}
