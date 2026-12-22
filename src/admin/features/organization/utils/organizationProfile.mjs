export const BUSINESS_TYPES = Object.freeze([
  ["GROCERY", "Grocery"],
  ["SUPERMARKET", "Supermarket"],
  ["MALL", "Mall"],
  ["FRUIT_VEGETABLE", "Fruits & Vegetables"],
  ["DAIRY", "Dairy"],
  ["BAKERY", "Bakery"],
  ["RESTAURANT", "Restaurant"],
  ["OTHER", "Other"]
]);

const PROFILE_FIELDS = [
  "businessName",
  "legalName",
  "businessType",
  "email",
  "phone"
];

const ADDRESS_FIELDS = [
  "addressLine",
  "city",
  "district",
  "state",
  "pincode"
];

export function createProfileForm(organization) {
  return {
    businessName: organization.businessName || "",
    legalName: organization.legalName || "",
    businessType: organization.businessType || "GROCERY",
    email: organization.email || "",
    phone: organization.phone || "",

    address: {
      addressLine: organization.address?.addressLine || "",
      city: organization.address?.city || "",
      district: organization.address?.district || "",
      state: organization.address?.state || "",
      pincode: organization.address?.pincode || ""
    }
  };
}

export function buildProfileUpdate(organization, form) {
  const original = createProfileForm(organization);

  const payload = {};
  const address = {};

  for (const field of PROFILE_FIELDS) {
    const value = form[field].trim();

    if (value !== original[field].trim()) {
      payload[field] = value;
    }
  }

  for (const field of ADDRESS_FIELDS) {
    const value = form.address[field].trim();

    if (value !== original.address[field].trim()) {
      address[field] = value;
    }
  }

  if (Object.keys(address).length) {
    payload.address = address;
  }

  if (!Object.keys(payload).length) {
    return null;
  }

  if (!organization.updatedAt) {
    throw new Error(
      "Profile version unavailable. Refresh before editing."
    );
  }

  return {
    ...payload,
    expectedUpdatedAt: organization.updatedAt
  };
}
