import API_BASE_URL from "./api";

const ALLOWED_PAGES = new Set([
  "overview",
  "fresh",
  "kitchen",
  "mart",
  "careers",
  "partner",
  "terms",
  "privacy",
  "refund",
  "help",
  "faqs",
  "order-support",
  "delivery",
  "open-source",
  "licenses",
  "contact",
  "footer",
  "landing"
]);

export const isInfoPage = slug => ALLOWED_PAGES.has(slug) && slug !== "footer" && slug !== "landing";

// Reuse a just-resolved root entry on its immediate transition to /shop.
let recentLanding;
export function recentShopContent(){
  return recentLanding && Date.now()-recentLanding.time<5000 ? recentLanding.value : null;
}

export async function getPublishedWebsiteContent(
  slug,
  signal
) {
  if (!ALLOWED_PAGES.has(slug)) {
    throw new Error("Invalid website page.");
  }

  const timeout = AbortSignal.timeout(10000);

  const requestSignal = signal
    ? AbortSignal.any([signal, timeout])
    : timeout;

  const response = await fetch(
    `${API_BASE_URL}/api/website-content/${encodeURIComponent(slug)}`,
    {
      method: "GET",
      cache: "no-store",
      credentials: "omit",
      signal: requestSignal
    }
  );

  if (response.status === 404) {
    return null;
  }

  if (!response.ok) {
    throw new Error(
      "Website content temporarily unavailable."
    );
  }

  const data = await response.json();

  if (!data.success) {
    throw new Error("Invalid website content response.");
  }

  const content = data.content;

  if (
    !content ||
    typeof content.title !== "string" ||
    !Array.isArray(content.sections)
  ) {
    throw new Error("Invalid published content.");
  }

  const value={...content,version:data.version,publishedAt:data.publishedAt};
  if(slug==="landing")recentLanding={time:Date.now(),value};
  return value;
}
