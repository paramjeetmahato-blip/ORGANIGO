import API_BASE_URL from "../../../../services/api";
import { getToken, getUser } from "../../../../utils/auth";

const BASE = API_BASE_URL + "/api/website-content";

async function request(path, options = {}) {
  const token = getToken();

  if (!token || getUser()?.role !== "superadmin") {
    throw new Error("Super Admin login required.");
  }

  const response = await fetch(BASE + path, {
    method: options.method || "GET",
    cache: "no-store",
    signal: options.signal || AbortSignal.timeout(20000),

    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json"
    },

    ...(options.body !== undefined
      ? { body: JSON.stringify(options.body) }
      : {})
  });

  if (getToken() !== token) {
    throw new Error("Session changed. Please reload.");
  }

  const data = await response.json().catch(() => null);

  if (!response.ok || !data?.success) {
    const error = new Error(
      data?.message || "Website content request failed."
    );

    error.status = response.status;

    throw error;
  }

  return data;
}

const pagePath = slug =>
  "/admin/" + encodeURIComponent(slug);

export const websiteContentApi = {

  mediaLibrary(signal) { return request("/admin/media/library",{signal}); },

  listPages(signal) {
    return request("/admin/pages", { signal });
  },

  getPage(slug, signal) {
    return request(pagePath(slug), { signal });
  },

  saveDraft(slug, content, expectedRevision) {
    return request(pagePath(slug), {
      method: "PUT",
      body: {
        content,
        expectedRevision
      }
    });
  },

  publish(slug, expectedRevision) {
    return request(pagePath(slug) + "/publish", {
      method: "POST",
      body: { expectedRevision }
    });
  },

  history(slug, before, signal) {
    const query = before == null
      ? ""
      : "?before=" + encodeURIComponent(before);

    return request(
      pagePath(slug) + "/history" + query,
      { signal }
    );
  },

  getRevision(slug, version, signal) {
    return request(
      pagePath(slug) + "/history/" +
      encodeURIComponent(version),
      { signal }
    );
  },

  restore(slug, version, expectedRevision) {
    return request(pagePath(slug) + "/restore", {
      method: "POST",
      body: {
        version,
        expectedRevision
      }
    });
  }
};

export const WEBSITE_PAGES = Object.freeze([
  { slug: "landing", label: "Corporate landing page", group: "Company" },
  { slug: "overview", label: "Company Overview", group: "Company" },
  { slug: "fresh", label: "Fresh", group: "Departments" },
  { slug: "kitchen", label: "Kitchen", group: "Departments" },
  { slug: "mart", label: "Mart", group: "Departments" },
  { slug: "careers", label: "Careers", group: "Business" },
  { slug: "partner", label: "Partner With Us", group: "Business" },
  { slug: "terms", label: "Terms & Conditions", group: "Legal" },
  { slug: "privacy", label: "Privacy Policy", group: "Legal" },
  { slug: "refund", label: "Refund & Cancellation", group: "Legal" },
  { slug: "help", label: "Help Centre", group: "Support" },
  { slug: "faqs", label: "FAQs", group: "Support" },
  { slug: "order-support", label: "Order Support", group: "Support" },
  { slug: "delivery", label: "Delivery Information", group: "Support" },
  { slug: "open-source", label: "Open Source", group: "Legal" },
  { slug: "licenses", label: "Licenses", group: "Legal" },
  { slug: "contact", label: "Contact Us", group: "Company" },
  { slug: "footer", label: "Website Footer", group: "Company" }
]);
