export function openWhatsAppMessage(message) {
  window.open(
    "https://wa.me/?text=" + encodeURIComponent(message),
    "_blank",
    "noopener,noreferrer"
  );
}
