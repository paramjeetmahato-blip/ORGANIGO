import { prepPhoto } from "./prepPhotos.mjs";
import { matchesShop } from "./shopFilters.mjs";

export const normalizeProduct = (item) => {
  if (!item) return null;

  return {
    ...item,

    id: String(item._id || item.id || item.name),

    name: item.name || "Fresh Product",

    category: item.category || "Fresh Products",

    image: item.image || item.images?.[0] || "",

    images: [...new Set([
      item.image,
      ...(Array.isArray(item.images) ? item.images : [])
    ].filter(value => typeof value === "string" && value))]
      .slice(0, 4),

    quantity: item.unit || item.quantity || "1 Unit",

    price: Number(item.price ?? 0),

    oldPrice: Number(
      item.originalPrice ?? item.oldPrice ?? 0
    ),

    stock: Number(item.stock ?? 0),

    description: item.description || "",
  };
};

// Reuse the product details cart identity, seller scope and pack pricing.
export function productForPack(listing, pack) {
  return pack ? normalizeProduct({...listing,...pack,image:prepPhoto(listing,pack),_id:pack.id,productId:pack.id,requestedStoreId:listing.requestedStoreId,originalPrice:0}) : listing;
}

export function catalogPacks(listing, filters = {}) {
  return (listing?.packs || []).filter(pack =>
    pack.id && Number.isFinite(Number(pack.price)) && Number(pack.price)>=0 &&
    matchesShop({...listing,stock:pack.stock,packs:[pack]},filters)
  );
}

export function addRoom(product, existing = 0) {
  const stock = Number(product?.stock);
  return Number.isFinite(stock) ? Math.max(0,Math.min(100,Math.floor(stock))-Math.max(0,existing)) : 0;
}

export function packGroup(pack) {
  const unit = String(pack.unit || "");
  return unit.includes("/") ? unit.split("/")[0].trim() : "Pack";
}
