export const PROFILE_FIELDS = Object.freeze([
  "branchName",
  "phone",
  "email"
]);

export const ADDRESS_FIELDS = Object.freeze([
  "addressLine",
  "landmark",
  "city",
  "district",
  "state",
  "pincode"
]);

function text(value) {
  return typeof value === "string"
    ? value.trim()
    : "";
}

function normalize(key, value) {
  const cleaned = text(value);

  return key === "email"
    ? cleaned.toLowerCase()
    : cleaned;
}

export function createStoreProfileForm(store) {
  const form = {};

  for (const key of PROFILE_FIELDS) {
    form[key] = normalize(key, store?.[key]);
  }

  form.address = {};

  for (const key of ADDRESS_FIELDS) {
    form.address[key] = text(store?.address?.[key]);
  }

  return form;
}

export function buildStoreProfileUpdate(store, form) {
  const version = store?.updatedAt;

  if (
    typeof version !== "string" ||
    !Number.isFinite(Date.parse(version)) ||
    new Date(version).toISOString() !== version
  ) {
    throw new Error(
      "Store version unavailable. Refresh store details."
    );
  }

  const original = createStoreProfileForm(store);
  const current = createStoreProfileForm(form);

  const payload = {
    expectedUpdatedAt: version
  };

  for (const key of PROFILE_FIELDS) {
    if (original[key] !== current[key]) {
      payload[key] = current[key];
    }
  }

  const address = {};

  for (const key of ADDRESS_FIELDS) {
    if (original.address[key] !== current.address[key]) {
      address[key] = current.address[key];
    }
  }

  if (Object.keys(address).length) {
    if (store.marketplaceEnabled !== false) {
      throw new Error(
        "Disable marketplace delivery before editing the address."
      );
    }

    payload.address = address;
  }

  return Object.keys(payload).length > 1
    ? payload
    : null;
}
