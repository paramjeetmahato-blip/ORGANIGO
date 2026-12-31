import API from "../../../../services/api";
import { getToken } from "../../../../utils/auth";

const BASE = API + "/api/super-admin/organizations";

export class OrganizationApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "OrganizationApiError";
    this.status = status;
  }
}

async function request(path = "", options = {}) {
  const token = getToken();

  if (!token) {
    throw new OrganizationApiError(
      "Please sign in again.", 401
    );
  }

  const timeout = AbortSignal.timeout(10000);

  const response = await fetch(BASE + path, {
    method: options.method || "GET",
    ...(options.body !== undefined
      ? { body: JSON.stringify(options.body) }
      : {}),
    cache: "no-store",
    headers: {
      ...(options.body !== undefined
        ? { "Content-Type": "application/json" }
        : {}),
      Authorization: "Bearer " + token
    },
    signal: options.signal
      ? AbortSignal.any([options.signal, timeout])
      : timeout
  });

  if (getToken() !== token) {
    throw new OrganizationApiError(
      "Session changed.", 401
    );
  }

  if (response.status === 401 || response.status === 403) {
    throw new OrganizationApiError(
      "Your session is unavailable. Please sign in again.",
      response.status
    );
  }

  const data = await response.json();

  if (!response.ok || data.success !== true) {
    throw new OrganizationApiError(
      data.message || "Organization request failed.",
      response.status
    );
  }

  return data;
}

function validateId(id) {
  if (typeof id !== "string" || !/^[a-fA-F0-9]{24}$/.test(id)) {
    throw new Error("Invalid organization identifier.");
  }

  return encodeURIComponent(id);
}

export async function getOrganizations(signal) {
  const data = await request("", { signal });

  if (!Array.isArray(data.organizations)) {
    throw new Error("Invalid organization response.");
  }

  return data.organizations;
}

export async function getOrganization(id, signal) {
  const data = await request(
    "/" + validateId(id),
    { signal }
  );

  if (!data.organization || typeof data.organization !== "object") {
    throw new Error("Invalid organization details.");
  }

  return data.organization;
}

const ALLOWED_ACTIONS = new Set([
  "approve",
  "reject",
  "suspend",
  "reactivate"
]);

export async function changeOrganizationStatus(id, action) {
  if (!ALLOWED_ACTIONS.has(action)) {
    throw new Error("Invalid organization action.");
  }

  return request(
    "/" + validateId(id) + "/" + action,
    { method: "PATCH" }
  );
}

export async function saveOrganizationProfile(id, profile) {
  return request(
    "/" + validateId(id) + "/profile",
    {
      method: "PATCH",
      body: profile
    }
  );
}

export function getCompanySetup(signal) {
  return request("/company/setup", { signal });
}

export function saveCompanySetup(body) {
  return request("/company/setup", { method:"PUT", body });
}

export function loadCompliance(signal) {
  return request("/company/compliance", { signal });
}

async function certificateRequest(path, body, area = "compliance") {
  const token = getToken();
  if (!token) throw new OrganizationApiError("Sign in again.", 401);
  const response = await fetch(BASE + "/company/" + area + path, {
    method: body ? "PUT" : "GET",
    headers: { Authorization: "Bearer " + token },
    cache: "no-store",
    body,
    signal: AbortSignal.timeout(45000)
  });
  const result = response.ok && !body ? await response.blob() :
    await response.json().catch(() => null);
  if (token !== getToken()) throw new OrganizationApiError("Session changed.", 401);
  if (!response.ok || (body ? !result?.record : result?.type !== "application/octet-stream")) {
    throw new OrganizationApiError(result?.message || "Request failed. Refresh before retrying.", response.status);
  }
  return result;
}

export function saveCompliance(record, pdf) {
  const body = new Blob([JSON.stringify(record) + "\n", ...(pdf ? [pdf] : [])],
    { type: "application/octet-stream" });
  return certificateRequest("", body);
}

export async function downloadCompliance(id) {
  const file = await certificateRequest("/" + validateId(id) + "/certificate");
  downloadPdf(file, "certificate-" + id + ".pdf");
}

export function getOwnership(signal) {
  return request("/company/ownership", {signal});
}

export function saveOwner(record, pdf) {
  const body = new Blob([JSON.stringify(record) + "\n", ...(pdf ? [pdf] : [])],
    {type:"application/octet-stream"});
  return certificateRequest("",body,"ownership");
}

export async function downloadAgreement(id) {
  const file=await certificateRequest("/"+validateId(id)+"/document", undefined, "ownership");
  downloadPdf(file,"agreement-"+id+".pdf");
}

function downloadPdf(file,name) {
  const href = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = href;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(href), 60000);
}
