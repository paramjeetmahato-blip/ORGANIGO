// Preserve existing page-specific display formats.

export const formatGroupedPrice = amount =>
  `₹${Number(amount || 0).toLocaleString("en-IN")}`;

export const formatFixedPrice = value =>
  `₹${Number(value || 0).toFixed(2)}`;

export const formatPriceNumber = price =>
  Number(price || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2
  });

export const formatCartPrice = amount =>
  `₹${formatPriceNumber(amount)}`;

const dateOptions = {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit"
};

export function formatOrderDate(value) {
  if (!value) return "Date unavailable";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Date unavailable";
  }

  return date.toLocaleString("en-IN", dateOptions);
}

export function formatCustomerOrderDate(value) {
  if (!value) return "Date unavailable";

  return new Date(value).toLocaleString(
    "en-IN", dateOptions
  );
}

export function formatTrackingDate(value) {
  if (!value) return "";

  return new Date(value).toLocaleString(
    "en-IN", dateOptions
  );
}

export function formatRiderDate(value) {
  if (!value) return "N/A";

  return new Date(value).toLocaleString("en-IN");
}
